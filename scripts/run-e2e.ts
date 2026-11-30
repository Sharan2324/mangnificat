import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/crypto";
import { syncSystemRolesAndPermissions } from "../src/server/services/rbac-bootstrap";
import {
  assertIsolatedTestDatabaseTarget,
  buildIsolatedChildDatabaseEnv,
  buildIsolatedE2EServerEnv,
  createE2ERunResourceTracker,
  createIsolatedTestServerTarget,
  type IsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  type LiveDatabaseIdentityRow,
  normalizeLoopbackDatabaseUrl,
  runIsolatedPrismaMigrateDeploy,
  verifyLiveTestDatabaseIdentity,
} from "../tests/setup/db-isolation-guard";

function ensureE2EPrismaDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "e2e");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

function runNodeScript(
  scriptPath: string,
  args: string[],
  env: Record<string, string | undefined>
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      stdio: "inherit",
      shell: false,
      env: buildIsolatedChildDatabaseEnv(process.env, env),
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function waitForHealth(
  url: string,
  timeoutMs = 90_000,
  checkAbort?: () => Error | null
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const abortErr = checkAbort?.();
    if (abortErr) {
      throw abortErr;
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function seedE2EAdmin(
  databaseUrl: string,
  activeTarget: IsolatedTestServerTarget
) {
  assertIsolatedTestDatabaseTarget(databaseUrl, activeTarget);
  const [passwordHash, memberPwHash] = await Promise.all([
    hashPassword("AdminPass2026!"),
    hashPassword("MemberPass2026!"),
  ]);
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
            passwordHash,
            status: "ACTIVE",
            emailVerifiedAt: new Date(),
          },
        });
        await tx.userRole.create({
          data: { userId: admin.id, roleId: adminRole.id },
        });

        const [clubRole, studentRole] = await Promise.all([
          tx.role.findUniqueOrThrow({ where: { key: "CLUB_MEMBER" } }),
          tx.role.findUniqueOrThrow({ where: { key: "STUDENT" } }),
        ]);
        const fixtureUsers: Array<{
          email: string;
          name: string;
          roleId: string;
        }> = [
          { email: "comm.a.e2e@college.edu", name: "Asha Member", roleId: clubRole.id },
          { email: "comm.b.e2e@college.edu", name: "Vikram Member", roleId: clubRole.id },
          { email: "comm.student.e2e@college.edu", name: "Student Guest", roleId: studentRole.id },
          { email: "comm.unclubbed.e2e@college.edu", name: "Unclubbed User", roleId: clubRole.id },
        ];
        for (const fx of fixtureUsers) {
          const u = await tx.user.create({
            data: {
              email: fx.email,
              name: fx.name,
              passwordHash: memberPwHash,
              status: "ACTIVE",
              emailVerifiedAt: new Date(),
            },
          });
          await tx.userRole.create({
            data: { userId: u.id, roleId: fx.roleId },
          });
        }
      },
      { timeout: 30_000 }
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

async function main() {
  const originalLocalAppData = process.env.LOCALAPPDATA;
  const originalAppData = process.env.APPDATA;
  const playwrightBrowsersPath =
    process.env.PLAYWRIGHT_BROWSERS_PATH ??
    (originalLocalAppData
      ? path.join(originalLocalAppData, "ms-playwright")
      : undefined);

  const port = String(process.env.E2E_PORT ?? 3100);
  const baseUrl = `http://127.0.0.1:${port}`;
  const e2eNextDir = path.resolve(process.cwd(), ".next-e2e");
  const serverName = `magnificate-e2e-${process.pid}`;

  const tracker = createE2ERunResourceTracker();
  const handleInterrupt = async () => {
    await tracker.cleanup();
    process.exit(130);
  };

  process.on("SIGINT", handleInterrupt);
  process.on("SIGTERM", handleInterrupt);
  process.on("SIGBREAK", handleInterrupt);

  let exitCode = 1;

  try {
    ensureE2EPrismaDirs();
    const e2eUploads = tracker.createOwnedTempUploadDir();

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

    await seedE2EAdmin(dbUrl, e2eTarget);

    const nextCli = path.resolve(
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
      uploadDir: e2eUploads,
      distDir: ".next-e2e",
      logLevel: "warn",
    });

    tracker.prepareOwnedNextDistDir(e2eNextDir);
    let nextSpawnError: Error | null = null;
    const nextChild = tracker.registerOwnedNextProcess(
      spawn(
        process.execPath,
        [nextCli, "dev", "--webpack", "-H", "127.0.0.1", "-p", port],
        {
          stdio: ["ignore", "pipe", "pipe"],
          shell: false,
          env: isolatedNextEnv,
        }
      )
    );

    nextChild.once("error", (err) => {
      nextSpawnError = err;
    });
    nextChild.once("exit", (code) => {
      if (code !== null && code !== 0 && !nextSpawnError) {
        nextSpawnError = new Error(
          `Next.js E2E server exited prematurely with code ${code}`
        );
      }
    });

    nextChild.stdout?.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
    nextChild.stderr?.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

    await waitForHealth(
      `${baseUrl}/api/health`,
      120_000,
      () => nextSpawnError
    );

    const playwrightCli = path.resolve(
      process.cwd(),
      "node_modules",
      "@playwright",
      "test",
      "cli.js"
    );
    exitCode = await runNodeScript(
      playwrightCli,
      ["test", ...process.argv.slice(2)],
      {
        E2E_MANAGED: "1",
        E2E_BASE_URL: baseUrl,
        LOCALAPPDATA: originalLocalAppData,
        APPDATA: originalAppData,
        ...(playwrightBrowsersPath
          ? { PLAYWRIGHT_BROWSERS_PATH: playwrightBrowsersPath }
          : {}),
      }
    );
  } finally {
    process.off("SIGINT", handleInterrupt);
    process.off("SIGTERM", handleInterrupt);
    process.off("SIGBREAK", handleInterrupt);
    await tracker.cleanup();
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error("E2E runner failed:", err);
  process.exit(1);
});
