import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/crypto";
import { syncSystemRolesAndPermissions } from "../src/server/services/rbac-bootstrap";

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
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

async function waitForHealth(url: string, timeoutMs = 90_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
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

function killProcessTree(child: ChildProcess | null): Promise<void> {
  if (!child || !child.pid) return Promise.resolve();
  if (process.platform === "win32") {
    return new Promise((resolve) => {
      const killer = spawn(
        "taskkill",
        ["/PID", String(child.pid), "/T", "/F"],
        { stdio: "ignore", shell: false }
      );
      killer.on("exit", () => resolve());
      killer.on("error", () => resolve());
    });
  }
  child.kill("SIGTERM");
  return Promise.resolve();
}

async function seedE2EAdmin(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await syncSystemRolesAndPermissions(prisma);
    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { key: "ADMIN" },
    });
    const passwordHash = await hashPassword("AdminPass2026!");
    const admin = await prisma.user.create({
      data: {
        email: "admin.e2e@college.edu",
        name: "E2E Admin",
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
    });
    await prisma.userRole.create({
      data: { userId: admin.id, roleId: adminRole.id },
    });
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

  ensureE2EPrismaDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");

  const port = String(process.env.E2E_PORT ?? 3100);
  const baseUrl = `http://127.0.0.1:${port}`;
  const e2eUploads = path.join(
    os.tmpdir(),
    `magnificate-e2e-uploads-${process.pid}`
  );
  const e2eNextDir = path.resolve(process.cwd(), ".next-e2e");

  const dbServer = await startPrismaDevServer({
    name: `magnificate-e2e-${process.pid}`,
    persistenceMode: "stateless",
  });

  const dbUrl = dbServer.database.connectionString.replace("localhost", "127.0.0.1");
  const shadowUrl = dbServer.shadowDatabase.connectionString.replace("localhost", "127.0.0.1");

  let nextChild: ChildProcess | null = null;
  let exitCode = 1;

  try {
    const prismaCli = path.resolve(
      process.cwd(),
      "node_modules",
      "prisma",
      "build",
      "index.js"
    );
    const migCode = await runNodeScript(prismaCli, ["migrate", "deploy"], {
      DATABASE_URL: dbUrl,
      SHADOW_DATABASE_URL: shadowUrl,
    });
    if (migCode !== 0) {
      throw new Error(`prisma migrate deploy exited with code ${migCode}`);
    }

    await seedE2EAdmin(dbUrl);

    const nextCli = path.resolve(
      process.cwd(),
      "node_modules",
      "next",
      "dist",
      "bin",
      "next"
    );

    nextChild = spawn(
      process.execPath,
      [nextCli, "dev", "--webpack", "-H", "127.0.0.1", "-p", port],
      {
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
        env: {
          ...process.env,
          NODE_ENV: "development",
          DATABASE_URL: dbUrl,
          SHADOW_DATABASE_URL: shadowUrl,
          APP_URL: baseUrl,
          SESSION_SECRET:
            "e2e-session-secret-0123456789abcdef0123456789abcdef",
          INVITATION_HMAC_SECRET:
            "e2e-invitation-hmac-secret-0123456789abcdef0123456",
          ENABLE_TEST_ENDPOINTS: "true",
          LOCAL_UPLOAD_DIR: e2eUploads,
          LOG_LEVEL: "warn",
          NEXT_DIST_DIR: ".next-e2e",
          // @prisma/dev (PGlite TCP proxy) shares unnamed prepared statements across concurrent sockets
          DB_POOL_MAX: "1",
        },
      }
    );

    nextChild.stdout?.on("data", (chunk) => process.stdout.write(`[next] ${chunk}`));
    nextChild.stderr?.on("data", (chunk) => process.stderr.write(`[next] ${chunk}`));

    await waitForHealth(`${baseUrl}/api/health`, 120_000);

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
    await killProcessTree(nextChild);
    await Promise.race([
      dbServer.close().catch(() => undefined),
      new Promise((r) => setTimeout(r, 2000)),
    ]);
    await fs.promises.rm(e2eUploads, { recursive: true, force: true }).catch(() => undefined);
    await fs.promises.rm(e2eNextDir, { recursive: true, force: true }).catch(() => undefined);
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error("E2E runner failed:", err);
  process.exit(1);
});
