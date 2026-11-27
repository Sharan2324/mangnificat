import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { Server as PrismaDevServer } from "@prisma/dev";
import { clearDevInvitationDeliveries } from "@/lib/auth/dev-mailbox";
import { disconnectPrisma, getPrisma } from "@/lib/db/prisma";
import { resetEnvCacheForTesting } from "@/lib/env";
import { syncSystemRolesAndPermissions } from "@/server/services/rbac-bootstrap";

let activeServer: PrismaDevServer | null = null;
let initialized = false;

function ensureTestPrismaDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "vitest");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

function runMigrateDeploy(databaseUrl: string, shadowDatabaseUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const prismaCli = path.resolve(
      process.cwd(),
      "node_modules",
      "prisma",
      "build",
      "index.js"
    );
    const child = spawn(process.execPath, [prismaCli, "migrate", "deploy"], {
      stdio: "pipe",
      shell: false,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        SHADOW_DATABASE_URL: shadowDatabaseUrl,
      },
    });
    let stderr = "";
    child.stderr?.on("data", (d) => {
      stderr += String(d);
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`prisma migrate deploy failed (${code}): ${stderr}`));
    });
  });
}

export async function startIsolatedTestDatabase() {
  if (initialized && activeServer) {
    return getPrisma();
  }

  ensureTestPrismaDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");
  activeServer = await startPrismaDevServer({
    name: `magnificate-vitest-${process.pid}`,
    persistenceMode: "stateless",
  });

  const dbUrl = activeServer.database.connectionString.replace("localhost", "127.0.0.1");
  const shadowUrl = activeServer.shadowDatabase.connectionString.replace("localhost", "127.0.0.1");

  process.env.DATABASE_URL = dbUrl;
  process.env.SHADOW_DATABASE_URL = shadowUrl;
  process.env.DB_POOL_MAX = "1";
  resetEnvCacheForTesting();

  await runMigrateDeploy(dbUrl, shadowUrl);

  const prisma = getPrisma();
  await syncSystemRolesAndPermissions(prisma);
  initialized = true;
  return prisma;
}

export async function resetIsolatedTestDatabase() {
  const prisma = await startIsolatedTestDatabase();
  clearDevInvitationDeliveries();

  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "AuditLog",
      "RateLimitEntry",
      "MediaAsset",
      "PublicContentBlock",
      "Announcement",
      "MemoryItem",
      "GalleryItem",
      "SecretSantaPair",
      "SecretSantaParticipant",
      "SecretSantaCampaign",
      "ParticipationRecord",
      "ScheduleItem",
      "TreasureHuntSubmission",
      "TreasureHuntProgress",
      "TreasureHuntClue",
      "TreasureHuntParticipant",
      "TreasureHuntTeam",
      "TreasureHuntConfig",
      "UnsentLetter",
      "EventRegistrationParticipant",
      "EventRegistration",
      "EventAudienceParticipant",
      "EventAssignment",
      "Event",
      "MemberResponsibility",
      "ClubMembership",
      "Club",
      "PasswordResetToken",
      "Invitation",
      "Session",
      "UserPermission",
      "UserRole",
      "PlatformSetting",
      "User"
    RESTART IDENTITY CASCADE
  `);
}

export async function stopIsolatedTestDatabase() {
  await disconnectPrisma();
  if (activeServer) {
    await activeServer.close();
    activeServer = null;
  }
  initialized = false;
  await fs.promises.rm(path.resolve(process.cwd(), "storage", "test-uploads"), {
    recursive: true,
    force: true,
  });
}
