import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/auth/crypto";
import { syncSystemRolesAndPermissions } from "../../src/server/services/rbac-bootstrap";
import {
  assertIsolatedTestDatabaseTarget,
  buildIsolatedE2EServerEnv,
  createE2ERunResourceTracker,
  createIsolatedTestServerTarget,
  type IsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  type LiveDatabaseIdentityRow,
  normalizeLoopbackDatabaseUrl,
  runIsolatedPrismaMigrateDeploy,
  verifyLiveTestDatabaseIdentity,
} from "../setup/db-isolation-guard";

function ensureE2EPrismaDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "e2e");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

async function seedE2EAccounts(
  databaseUrl: string,
  activeTarget: IsolatedTestServerTarget
) {
  assertIsolatedTestDatabaseTarget(databaseUrl, activeTarget);
  const adminHash = await hashPassword("AdminPass2026!");
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    // Connection-bound interactive transaction (`@prisma/adapter-pg` checks out one PoolClient)
    await prisma.$transaction(
      async (tx) => {
        await verifyLiveTestDatabaseIdentity({
          targetUrl: databaseUrl,
          activeTarget,
          queryIdentity: () =>
            tx.$queryRawUnsafe<LiveDatabaseIdentityRow[]>(LIVE_IDENTITY_SQL),
        });

        await syncSystemRolesAndPermissions(tx as unknown as PrismaClient);

        const adminRole = await tx.role.findUniqueOrThrow({
          where: { key: "ADMIN" },
        });
        const admin = await tx.user.create({
          data: {
            email: "admin.e2e@college.edu",
            name: "E2E Admin",
            passwordHash: adminHash,
            status: "ACTIVE",
            emailVerifiedAt: new Date(),
          },
        });
        await tx.userRole.create({
          data: { userId: admin.id, roleId: adminRole.id },
        });
      },
      { timeout: 30_000 }
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

async function main() {
  const port = String(process.env.E2E_PORT ?? 3100);
  const baseUrl = `http://127.0.0.1:${port}`;
  const e2eNextDir = path.resolve(process.cwd(), ".next-e2e");
  const serverName = `magnificate-e2e-${process.pid}`;

  const tracker = createE2ERunResourceTracker();
  const handleSignalShutdown = async () => {
    await tracker.cleanup();
    process.exit(0);
  };

  process.on("SIGINT", handleSignalShutdown);
  process.on("SIGTERM", handleSignalShutdown);
  process.on("SIGBREAK", handleSignalShutdown);
  process.stdin.on("end", handleSignalShutdown);

  let exitCode = 0;
  try {
    ensureE2EPrismaDirs();
    const e2eUploadsDir = tracker.createOwnedTempUploadDir();

    const { startPrismaDevServer } = await import("@prisma/dev");
    const dbServer = tracker.registerOwnedDbServer(
      await startPrismaDevServer({
        name: serverName,
        persistenceMode: "stateless",
      })
    );

    const dbUrl = normalizeLoopbackDatabaseUrl(
      dbServer.database.connectionString,
      "dbServer.database.connectionString"
    );
    const shadowUrl = normalizeLoopbackDatabaseUrl(
      dbServer.shadowDatabase.connectionString,
      "dbServer.shadowDatabase.connectionString"
    );

    const e2eTarget = createIsolatedTestServerTarget({
      serverName,
      connectionString: dbUrl,
      shadowConnectionString: shadowUrl,
      isPrismaDevEmbedded: true,
    });

    await runIsolatedPrismaMigrateDeploy({
      databaseUrl: dbUrl,
      shadowDatabaseUrl: shadowUrl,
      activeTarget: e2eTarget,
      isServerActive: () => tracker.hasActiveDbServer(),
      stdio: "inherit",
    });

    await seedE2EAccounts(dbUrl, e2eTarget);

    const nextBin = path.resolve(
      process.cwd(),
      "node_modules",
      "next",
      "dist",
      "bin",
      "next"
    );

    const isolatedNextEnv = buildIsolatedE2EServerEnv({
      baseEnv: process.env,
      activeTarget: e2eTarget,
      shadowDatabaseUrl: shadowUrl,
      baseUrl,
      uploadDir: e2eUploadsDir,
      distDir: ".next-e2e",
      logLevel: "warn",
    });

    tracker.prepareOwnedNextDistDir(e2eNextDir);
    const nextChild = tracker.registerOwnedNextProcess(
      spawn(
        process.execPath,
        [nextBin, "dev", "--webpack", "-H", "127.0.0.1", "-p", port],
        {
          stdio: "inherit",
          shell: false,
          env: isolatedNextEnv,
        }
      )
    );

    exitCode = await new Promise<number>((resolve, reject) => {
      nextChild.once("error", reject);
      nextChild.once("exit", (code) => resolve(code ?? 0));
    });
  } finally {
    process.off("SIGINT", handleSignalShutdown);
    process.off("SIGTERM", handleSignalShutdown);
    process.off("SIGBREAK", handleSignalShutdown);
    process.stdin.off("end", handleSignalShutdown);
    await tracker.cleanup();
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error("E2E server startup error:", err);
  process.exit(1);
});
