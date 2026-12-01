import "server-only";
import { performance } from "node:perf_hooks";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolClient } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";

const globalForPrisma = globalThis as unknown as {
  prismaPool?: Pool;
  prismaClient?: PrismaClient;
  prismaConnectionString?: string;
};

const MAX_HEALTH_TIMEOUT_MS = 2_500;
const HEALTH_CLEANUP_BUDGET_MS = 250;
const HEALTH_CHECKOUT_TIMEOUT_MS = MAX_HEALTH_TIMEOUT_MS - HEALTH_CLEANUP_BUDGET_MS;
let healthCheckInFlight: Promise<{ connected: boolean; latencyMs: number }> | undefined;

function createPrismaClient(connectionString: string): {
  pool: Pool;
  client: PrismaClient;
} {
  const envPoolMax = Number(process.env.DB_POOL_MAX);
  const poolMax =
    Number.isInteger(envPoolMax) && envPoolMax >= 1 && envPoolMax <= 50
      ? envPoolMax
      : process.env.NODE_ENV === "production"
        ? 15
        : 5;

  const env = getEnv();
  const pool = new Pool({
    connectionString,
    max: poolMax,
    connectionTimeoutMillis: env.DB_POOL_CONNECT_TIMEOUT_MS,
    idleTimeoutMillis: env.DB_POOL_IDLE_TIMEOUT_MS,
    statement_timeout: env.DB_POOL_STATEMENT_TIMEOUT_MS,
    query_timeout: env.DB_POOL_QUERY_TIMEOUT_MS,
  });
  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  return { pool, client };
}

export function getPrisma(): PrismaClient {
  const env = getEnv();

  if (
    globalForPrisma.prismaClient &&
    globalForPrisma.prismaConnectionString === env.DATABASE_URL
  ) {
    return globalForPrisma.prismaClient;
  }

  if (globalForPrisma.prismaPool) {
    void globalForPrisma.prismaPool.end().catch(() => undefined);
  }

  const { pool, client } = createPrismaClient(env.DATABASE_URL);
  globalForPrisma.prismaPool = pool;
  globalForPrisma.prismaClient = client;
  globalForPrisma.prismaConnectionString = env.DATABASE_URL;

  return client;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.prismaClient) {
    await globalForPrisma.prismaClient.$disconnect().catch(() => undefined);
    globalForPrisma.prismaClient = undefined;
  }
  if (globalForPrisma.prismaPool) {
    await globalForPrisma.prismaPool.end().catch(() => undefined);
    globalForPrisma.prismaPool = undefined;
  }
  globalForPrisma.prismaConnectionString = undefined;
}

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  latencyMs: number;
}> {
  if (healthCheckInFlight) return healthCheckInFlight;

  const check = runDatabaseHealthCheck();
  healthCheckInFlight = check;
  try {
    return await check;
  } finally {
    if (healthCheckInFlight === check) healthCheckInFlight = undefined;
  }
}

async function runDatabaseHealthCheck(): Promise<{
  connected: boolean;
  latencyMs: number;
}> {
  const started = performance.now();
  let activeLifecycle: ClientLifecycle | undefined;
  let timedOut = false;
  const totalBudgetMs = Math.min(
    getEnv().DB_HEALTH_TIMEOUT_MS,
    MAX_HEALTH_TIMEOUT_MS
  );
  const deadline = started + totalBudgetMs;
  // Reserve rollback/release time inside the externally observable health-check
  // deadline; cleanup must never extend the 2.5s cap.
  const workDeadline = deadline - Math.min(HEALTH_CLEANUP_BUDGET_MS, totalBudgetMs);
  let resolveDeadline!: () => void;
  const deadlineReached = new Promise<never>((_, reject) => {
    resolveDeadline = () => reject(new Error("Database health check timed out"));
  });
  const expire = () => {
    if (timedOut) return;
    timedOut = true;
    if (activeLifecycle) activeLifecycle.discard();
    resolveDeadline();
  };
  const timeoutHandle: NodeJS.Timeout | undefined = setTimeout(
    expire,
    Math.max(1, workDeadline - performance.now())
  );
  let checkoutTimer: NodeJS.Timeout | undefined;
  const checkoutExpired = new Promise<never>((_, reject) => {
    checkoutTimer = setTimeout(() => reject(new Error("Database pool checkout timed out")), HEALTH_CHECKOUT_TIMEOUT_MS);
  });

  let probeTimer: NodeJS.Timeout | undefined;
  const cleanupTimer = (handle: NodeJS.Timeout | undefined) => {
    if (handle) clearTimeout(handle);
  };

  try {
    const checkout = getPool().connect();
    void checkout.then((lateClient) => {
      if (timedOut) createClientLifecycle(lateClient).discard();
    }, () => undefined);
    const client = await Promise.race([checkout, checkoutExpired, deadlineReached]);
    cleanupTimer(checkoutTimer);
    activeLifecycle = createClientLifecycle(client);
    if (timedOut) throw new Error("Database health check timed out");
    const remainingMs = Math.max(1, Math.floor(workDeadline - performance.now()));
    const probeDeadline = new Promise<never>((_, reject) => {
      probeTimer = setTimeout(() => reject(new Error("Database probe timed out")), remainingMs);
    });
    await Promise.race([runHealthProbe(client, remainingMs), probeDeadline, deadlineReached]);
    cleanupTimer(probeTimer);
    if (timedOut) throw new Error("Database health check timed out");
    activeLifecycle.releaseHealthy();
    activeLifecycle = undefined;
    return { connected: true, latencyMs: Math.round(performance.now() - started) };
  } catch {
    cleanupTimer(checkoutTimer);
    cleanupTimer(probeTimer);
    if (activeLifecycle) activeLifecycle.discard();
    return { connected: false, latencyMs: Math.round(performance.now() - started) };
  } finally {
    cleanupTimer(timeoutHandle);
  }
}

interface ClientLifecycle {
  releaseHealthy: () => void;
  discard: () => void;
}

function createClientLifecycle(client: PoolClient): ClientLifecycle {
  let terminal = false;
  return {
    releaseHealthy() {
      if (terminal) return;
      terminal = true;
      client.release();
    },
    discard() {
      if (terminal) return;
      terminal = true;
      client.release(true);
    },
  };
}

async function runHealthProbe(client: PoolClient, timeoutMs: number): Promise<void> {
  await client.query("BEGIN");
  await client.query(`SET LOCAL statement_timeout = ${timeoutMs}`);
  await client.query("SELECT 1");
  await client.query("COMMIT");
}

function getPool(): Pool {
  getPrisma();
  if (!globalForPrisma.prismaPool) throw new Error("Database pool unavailable");
  return globalForPrisma.prismaPool;
}
