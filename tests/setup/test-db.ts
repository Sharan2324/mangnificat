import fs from "node:fs";
import path from "node:path";
import type { Server as PrismaDevServer } from "@prisma/dev";
import type { PrismaClient } from "@/generated/prisma/client";
import { clearDevInvitationDeliveries } from "@/lib/auth/dev-mailbox";
import { disconnectPrisma, getPrisma } from "@/lib/db/prisma";
import { resetEnvCacheForTesting } from "@/lib/env";
import { syncSystemRolesAndPermissions } from "@/server/services/rbac-bootstrap";
import {
  assertIsolatedShadowDatabaseTarget,
  assertIsolatedTestDatabaseTarget,
  createIsolatedTestServerTarget,
  type IsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  type LiveDatabaseIdentityRow,
  normalizeLoopbackDatabaseUrl,
  parseAndValidateDatabaseEndpoint,
  runIsolatedPrismaMigrateDeploy,
  sanitizeAmbientTestEnvironment,
  TestDatabaseIsolationError,
  verifyLiveShadowDatabaseIdentity,
  verifyLiveTestDatabaseIdentity,
} from "./db-isolation-guard";

export {
  assertIsolatedShadowDatabaseTarget,
  assertIsolatedTestDatabaseTarget,
  createIsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  normalizeLoopbackDatabaseUrl,
  runIsolatedPrismaMigrateDeploy,
  TestDatabaseIsolationError,
  verifyLiveShadowDatabaseIdentity,
  verifyLiveTestDatabaseIdentity,
};
export type { IsolatedTestServerTarget, LiveDatabaseIdentityRow };

const TRUNCATE_ALL_TEST_TABLES_SQL = `
  TRUNCATE TABLE
    "AuditLog",
    "RateLimitEntry",
    "TreeWish",
    "CommunityPostReport",
    "CommunityPostLike",
    "CommunityPost",
    "EmailDeliveryLog",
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
`;

// Reset TreeConfiguration singleton row (not in TRUNCATE because it must
// always exist; CASCADE would delete it along with User rows above).
const RESET_TREE_CONFIGURATION_SQL = `
  INSERT INTO "TreeConfiguration" ("id", "wishCount", "updatedAt")
  VALUES ('singleton', 0, NOW())
  ON CONFLICT ("id") DO UPDATE
    SET "wishCount" = 0,
        "lockedAt"  = NULL,
        "updatedAt" = NOW()
`;

let activeServer: PrismaDevServer | null = null;
let activeIsolatedTarget: IsolatedTestServerTarget | null = null;
let initialized = false;

export function getActiveIsolatedTestTarget(): IsolatedTestServerTarget | null {
  return activeIsolatedTarget;
}

function ensureTestPrismaDirs() {
  const root = path.resolve(process.cwd(), ".prisma-dev", "vitest");
  const localAppData = path.join(root, "local");
  const appData = path.join(root, "roaming");
  fs.mkdirSync(localAppData, { recursive: true });
  fs.mkdirSync(appData, { recursive: true });
  process.env.LOCALAPPDATA = localAppData;
  process.env.APPDATA = appData;
}

export async function startIsolatedTestDatabase() {
  if (initialized && activeServer && activeIsolatedTarget) {
    assertIsolatedTestDatabaseTarget(
      process.env.DATABASE_URL,
      activeIsolatedTarget
    );
    assertIsolatedShadowDatabaseTarget(
      process.env.SHADOW_DATABASE_URL,
      activeIsolatedTarget
    );
    return getPrisma();
  }

  // Fail closed if an unisolated host DATABASE_URL (e.g. :5432 or /magnificate)
  // is present in process.env before the isolated server boots.
  if (process.env.DATABASE_URL) {
    parseAndValidateDatabaseEndpoint(
      process.env.DATABASE_URL,
      "ambient process.env.DATABASE_URL",
      { allowUnitSentinel: true }
    );
  }

  ensureTestPrismaDirs();
  const { startPrismaDevServer } = await import("@prisma/dev");
  const serverName = `magnificate-vitest-${process.pid}`;
  const server = await startPrismaDevServer({
    name: serverName,
    persistenceMode: "stateless",
  });
  activeServer = server;

  try {
    const dbUrl = normalizeLoopbackDatabaseUrl(
      server.database.connectionString,
      "activeServer.database.connectionString"
    );
    const shadowUrl = normalizeLoopbackDatabaseUrl(
      server.shadowDatabase.connectionString,
      "activeServer.shadowDatabase.connectionString"
    );

    const target = createIsolatedTestServerTarget({
      serverName,
      connectionString: dbUrl,
      shadowConnectionString: shadowUrl,
      isPrismaDevEmbedded: true,
    });
    activeIsolatedTarget = target;

    process.env.DATABASE_URL = dbUrl;
    process.env.SHADOW_DATABASE_URL = shadowUrl;
    process.env.DB_POOL_MAX = "1";
    resetEnvCacheForTesting();

    // Verifies static + live identity on BOTH primary and shadow databases BEFORE migrating
    await runIsolatedPrismaMigrateDeploy({
      databaseUrl: dbUrl,
      shadowDatabaseUrl: shadowUrl,
      activeTarget: target,
      isServerActive: () =>
        activeServer === server && activeIsolatedTarget === target,
      stdio: "pipe",
    });

    const prisma = getPrisma();
    // Connection-bound interactive transaction (`@prisma/adapter-pg` checks out one PoolClient)
    await prisma.$transaction(
      async (tx) => {
        await verifyLiveTestDatabaseIdentity({
          targetUrl: process.env.DATABASE_URL,
          activeTarget: target,
          queryIdentity: () =>
            tx.$queryRawUnsafe<LiveDatabaseIdentityRow[]>(LIVE_IDENTITY_SQL),
        });
        await syncSystemRolesAndPermissions(tx as unknown as PrismaClient);
      },
      { timeout: 30_000 }
    );

    initialized = true;
    return prisma;
  } catch (err) {
    await disconnectPrisma().catch(() => undefined);
    await server.close().catch(() => undefined);
    activeServer = null;
    activeIsolatedTarget = null;
    initialized = false;
    sanitizeAmbientTestEnvironment(process.env);
    resetEnvCacheForTesting();
    throw err;
  }
}

export interface ConnectionBoundResetClient {
  queryIdentity: () => Promise<ReadonlyArray<LiveDatabaseIdentityRow>>;
  executeRaw: (sql: string) => Promise<unknown>;
}

export async function executeIsolatedTruncateReset(options: {
  databaseUrl: string | undefined;
  activeTarget: IsolatedTestServerTarget | null | undefined;
  isServerActive?: () => boolean;
  runConnectionBound: <T>(
    work: (conn: ConnectionBoundResetClient) => Promise<T>
  ) => Promise<T>;
  onBeforeTruncate?: () => void;
}): Promise<void> {
  if (options.isServerActive && !options.isServerActive()) {
    throw new TestDatabaseIsolationError(
      "SERVER_NOT_ACTIVE",
      "Refusing database reset: isolated test server is no longer active."
    );
  }

  assertIsolatedTestDatabaseTarget(options.databaseUrl, options.activeTarget);

  await options.runConnectionBound(async (conn) => {
    await verifyLiveTestDatabaseIdentity({
      targetUrl: options.databaseUrl,
      activeTarget: options.activeTarget,
      queryIdentity: conn.queryIdentity,
    });

    options.onBeforeTruncate?.();
    await conn.executeRaw(TRUNCATE_ALL_TEST_TABLES_SQL);
    await conn.executeRaw(RESET_TREE_CONFIGURATION_SQL);
  });
}

export async function resetIsolatedTestDatabase() {
  const prisma = await startIsolatedTestDatabase();
  const expectedServer = activeServer;
  const expectedTarget = activeIsolatedTarget;

  await executeIsolatedTruncateReset({
    databaseUrl: process.env.DATABASE_URL,
    activeTarget: expectedTarget,
    isServerActive: () =>
      initialized &&
      expectedServer !== null &&
      activeServer === expectedServer &&
      activeIsolatedTarget === expectedTarget,
    runConnectionBound: (work) =>
      prisma.$transaction(
        (tx) =>
          work({
            queryIdentity: () =>
              tx.$queryRawUnsafe<LiveDatabaseIdentityRow[]>(LIVE_IDENTITY_SQL),
            executeRaw: (sql) => tx.$executeRawUnsafe(sql),
          }),
        { timeout: 30_000 }
      ),
    onBeforeTruncate: () => clearDevInvitationDeliveries(),
  });
}

export async function stopIsolatedTestDatabase() {
  await disconnectPrisma();
  if (activeServer) {
    await activeServer.close();
    activeServer = null;
  }
  activeIsolatedTarget = null;
  initialized = false;
  sanitizeAmbientTestEnvironment(process.env);
  resetEnvCacheForTesting();
  await fs.promises.rm(path.resolve(process.cwd(), "storage", "test-uploads"), {
    recursive: true,
    force: true,
  });
}
