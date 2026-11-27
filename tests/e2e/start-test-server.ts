import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/auth/crypto";
import { syncSystemRolesAndPermissions } from "../../src/server/services/rbac-bootstrap";

function ensureE2EPrismaDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "e2e");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

function runPrismaDeploy(databaseUrl: string, shadowDatabaseUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const prismaCli = path.resolve(
      process.cwd(),
      "node_modules",
      "prisma",
      "build",
      "index.js"
    );
    const child = spawn(process.execPath, [prismaCli, "migrate", "deploy"], {
      stdio: "inherit",
      shell: false,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        SHADOW_DATABASE_URL: shadowDatabaseUrl,
      },
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`prisma migrate deploy exited with code ${code}`));
    });
  });
}

async function seedE2EAccounts(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    await syncSystemRolesAndPermissions(prisma);

    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { key: "ADMIN" },
    });
    const adminHash = await hashPassword("AdminPass2026!");
    const admin = await prisma.user.create({
      data: {
        email: "admin.e2e@college.edu",
        name: "E2E Admin",
        passwordHash: adminHash,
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
  ensureE2EPrismaDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");

  const port = String(process.env.E2E_PORT ?? 3100);
  const baseUrl = `http://127.0.0.1:${port}`;

  const dbServer = await startPrismaDevServer({
    name: `magnificate-e2e-${process.pid}`,
    persistenceMode: "stateless",
  });

  const dbUrl = dbServer.database.connectionString.replace("localhost", "127.0.0.1");
  const shadowUrl = dbServer.shadowDatabase.connectionString.replace("localhost", "127.0.0.1");

  await runPrismaDeploy(dbUrl, shadowUrl);
  await seedE2EAccounts(dbUrl);

  const nextBin = path.resolve(
    process.cwd(),
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );

  const nextChild: ChildProcess = spawn(
    process.execPath,
    [nextBin, "dev", "--webpack", "-H", "127.0.0.1", "-p", port],
    {
      stdio: "inherit",
      shell: false,
      env: {
        ...process.env,
        NODE_ENV: "development",
        DATABASE_URL: dbUrl,
        SHADOW_DATABASE_URL: shadowUrl,
        APP_URL: baseUrl,
        SESSION_SECRET: "e2e-session-secret-0123456789abcdef0123456789abcdef",
        INVITATION_HMAC_SECRET:
          "e2e-invitation-hmac-secret-0123456789abcdef0123456",
        ENABLE_TEST_ENDPOINTS: "true",
        LOCAL_UPLOAD_DIR: path.join("storage", "e2e-uploads"),
        LOG_LEVEL: "warn",
      },
    }
  );

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    if (nextChild.pid && !nextChild.killed) {
      nextChild.kill("SIGKILL");
    }
    await Promise.race([
      dbServer.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.on("SIGBREAK", shutdown);
  process.stdin.on("end", shutdown);

  nextChild.on("exit", async (code) => {
    await dbServer.close().catch(() => undefined);
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("E2E server startup error:", err);
  process.exit(1);
});
