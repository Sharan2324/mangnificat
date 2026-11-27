import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../src/generated/prisma/client";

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
      env: { ...process.env, ...env },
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
  const server = await startPrismaDevServer({
    name: `magnificate-seed-verify-${process.pid}`,
    persistenceMode: "stateless",
  });

  try {
    const dbUrl = server.database.connectionString.replace("localhost", "127.0.0.1");
    const shadowUrl = server.shadowDatabase.connectionString.replace("localhost", "127.0.0.1");
    const prismaCli = path.resolve(process.cwd(), "node_modules/prisma/build/index.js");
    const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");

    const env = {
      DATABASE_URL: dbUrl,
      SHADOW_DATABASE_URL: shadowUrl,
      SEED_ADMIN_EMAIL: "seed.admin@college.edu",
      SEED_ADMIN_NAME: "Seed Admin",
      SEED_ADMIN_PASSWORD: "SeedAdminPassword2026!",
    };

    await runNode(prismaCli, ["migrate", "deploy"], env);
    // Run seed twice to prove idempotency
    await runNode(tsxCli, ["prisma/seed.ts"], env);
    await runNode(tsxCli, ["prisma/seed.ts"], env);

    const pool = new Pool({ connectionString: dbUrl });
    const adapter = new PrismaPg(pool);
    const prisma = new PrismaClient({ adapter });
    try {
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
    await server.close();
  }
}

main().catch((err) => {
  console.error("Seed verification failed:", err);
  process.exit(1);
});
