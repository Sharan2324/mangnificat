import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";

const globalForPrisma = globalThis as unknown as {
  prismaPool?: Pool;
  prismaClient?: PrismaClient;
  prismaConnectionString?: string;
};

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

  const pool = new Pool({
    connectionString,
    max: poolMax,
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
  const started = Date.now();
  try {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true, latencyMs: Date.now() - started };
  } catch {
    return { connected: false, latencyMs: Date.now() - started };
  }
}
