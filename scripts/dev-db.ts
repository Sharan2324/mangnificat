import "dotenv/config";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function ensureLocalPrismaDevDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

function runPrismaCommand(
  args: string[],
  env: Record<string, string | undefined>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const prismaCli = path.resolve(
      process.cwd(),
      "node_modules",
      "prisma",
      "build",
      "index.js"
    );
    const child = spawn(process.execPath, [prismaCli, ...args], {
      stdio: "inherit",
      shell: false,
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`prisma ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function main() {
  ensureLocalPrismaDevDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");

  const server = await startPrismaDevServer({
    name: "magnificate-dev",
    persistenceMode: "stateful",
    port: Number(process.env.PRISMA_DEV_HTTP_PORT ?? 51213),
    databasePort: Number(process.env.PRISMA_DEV_DB_PORT ?? 51214),
    shadowDatabasePort: Number(process.env.PRISMA_DEV_SHADOW_PORT ?? 51215),
    streamsPort: Number(process.env.PRISMA_DEV_STREAMS_PORT ?? 51216),
  });

  const dbUrl = server.database.connectionString.replace("localhost", "127.0.0.1");
  const shadowUrl = server.shadowDatabase.connectionString.replace("localhost", "127.0.0.1");

  console.log("Local PostgreSQL (@prisma/dev) listening.");
  console.log(`DATABASE_URL=${dbUrl}`);
  console.log(`SHADOW_DATABASE_URL=${shadowUrl}`);

  await runPrismaCommand(["migrate", "deploy"], {
    DATABASE_URL: dbUrl,
    SHADOW_DATABASE_URL: shadowUrl,
  });

  const shutdown = async () => {
    console.log("\nShutting down local PostgreSQL (@prisma/dev)...");
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start local PostgreSQL dev server:", err);
  process.exit(1);
});
