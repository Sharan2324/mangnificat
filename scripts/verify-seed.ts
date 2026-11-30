import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  buildMinimalIsolatedChildEnv,
  createIsolatedTestServerTarget,
  normalizeLoopbackDatabaseUrl,
  runIsolatedPrismaMigrateDeploy,
  withVerifiedIsolatedPgClient,
} from "../tests/setup/db-isolation-guard";

function ensureVerifyDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "seed-verify");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

function runNode(
  cli: string,
  args: string[],
  env: Record<string, string>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], {
      stdio: "inherit",
      shell: false,
      env: buildMinimalIsolatedChildEnv(process.env, env),
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cli} exited with code ${code}`));
    });
  });
}

async function main() {
  ensureVerifyDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");
  const serverName = `magnificate-seed-verify-${process.pid}`;
  const server = await startPrismaDevServer({
    name: serverName,
    persistenceMode: "stateless",
  });
  let serverOpen = true;

  try {
    const dbUrl = normalizeLoopbackDatabaseUrl(
      server.database.connectionString,
      "server.database.connectionString"
    );
    const shadowUrl = normalizeLoopbackDatabaseUrl(
      server.shadowDatabase.connectionString,
      "server.shadowDatabase.connectionString"
    );
    const target = createIsolatedTestServerTarget({
      serverName,
      connectionString: dbUrl,
      shadowConnectionString: shadowUrl,
      isPrismaDevEmbedded: true,
    });

    await runIsolatedPrismaMigrateDeploy({
      databaseUrl: dbUrl,
      shadowDatabaseUrl: shadowUrl,
      activeTarget: target,
      isServerActive: () => serverOpen,
      stdio: "inherit",
    });

    const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
    const env = {
      NODE_ENV: "test",
      DATABASE_URL: dbUrl,
      SHADOW_DATABASE_URL: shadowUrl,
      SEED_ADMIN_EMAIL: "seed.admin@college.edu",
      SEED_ADMIN_NAME: "Seed Admin",
      SEED_ADMIN_PASSWORD: "SeedAdminPassword2026!",
    };

    const pool = new Pool({ connectionString: dbUrl, max: 1 });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });
    try {
      // Run seed twice to prove idempotency after verifying live DB identity
      await withVerifiedIsolatedPgClient(
        { pool, targetUrl: dbUrl, activeTarget: target },
        async () => undefined
      );
      await runNode(tsxCli, ["prisma/seed.ts"], env);
      await runNode(tsxCli, ["prisma/seed.ts"], env);

      const counts = {
        roles: await prisma.role.count(),
        permissions: await prisma.permission.count(),
        rolePermissions: await prisma.rolePermission.count(),
        users: await prisma.user.count(),
        settings: await prisma.platformSetting.count(),
      };
      console.log("SEED_VERIFY_COUNTS:", JSON.stringify(counts));
    } finally {
      await prisma.$disconnect();
      await pool.end();
    }
  } finally {
    serverOpen = false;
    await server.close();
  }
}

main().catch((err) => {
  console.error("Seed verification failed:", err);
  process.exit(1);
});
