import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createIsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  type LiveDatabaseIdentityRow,
  runIsolatedPrismaMigrateDeploy,
  spawnIsolatedSqlFile,
  TestDatabaseIsolationError,
  verifyLiveShadowDatabaseIdentity,
  verifyLiveTestDatabaseIdentity,
  withVerifiedIsolatedPgClient,
} from "../setup/db-isolation-guard";
import {
  getActiveIsolatedTestTarget,
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
  stopIsolatedTestDatabase,
} from "../setup/test-db";

describe("T3.1 Live Isolated @prisma/dev Database Guard Verification (D1, D2, D4)", () => {
  beforeAll(async () => {
    await startIsolatedTestDatabase();
  });

  afterAll(async () => {
    await stopIsolatedTestDatabase();
  });

  it("verifies live primary & shadow @prisma/dev identities, connection-bound transaction PID/XID, and abort-before-TRUNCATE", async () => {
    const prisma = await startIsolatedTestDatabase();
    const activeTarget = getActiveIsolatedTestTarget();

    expect(activeTarget).not.toBeNull();
    expect(activeTarget!.hostname).toBe("127.0.0.1");
    expect(activeTarget!.port).not.toBe(5432);
    expect(activeTarget!.shadowPort).toBeDefined();
    expect(activeTarget!.shadowPort).not.toBe(5432);
    expect(activeTarget!.shadowPort).not.toBe(activeTarget!.port);
    expect(activeTarget!.databaseName.toLowerCase()).not.toBe("magnificate");
    expect(process.env.DB_POOL_MAX).toBe("1");

    const livePrimary = await verifyLiveTestDatabaseIdentity({
      targetUrl: process.env.DATABASE_URL,
      activeTarget,
      queryIdentity: () =>
        prisma.$queryRawUnsafe<LiveDatabaseIdentityRow[]>(LIVE_IDENTITY_SQL),
    });
    expect(livePrimary.db).toBe(activeTarget!.databaseName);

    // Verify live shadow database identity on the active @prisma/dev shadow server
    const shadowPool = new Pool({
      connectionString: activeTarget!.shadowConnectionString,
      max: 1,
    });
    try {
      const liveShadow = await verifyLiveShadowDatabaseIdentity({
        shadowUrl: activeTarget!.shadowConnectionString,
        activeTarget,
        queryIdentity: async () =>
          (await shadowPool.query<LiveDatabaseIdentityRow>(LIVE_IDENTITY_SQL))
            .rows,
      });
      expect(liveShadow.db).toBe(activeTarget!.shadowDatabaseName);
    } finally {
      await shadowPool.end();
    }

    // Prove Prisma interactive $transaction binds identity check + SQL to the exact same backend PID & transaction XID
    const txProof = await prisma.$transaction(async (tx) => {
      const first = await tx.$queryRawUnsafe<
        Array<{ pid: number; xid: string }>
      >("SELECT pg_backend_pid()::int AS pid, txid_current()::text AS xid");
      const second = await tx.$queryRawUnsafe<
        Array<{ pid: number; xid: string }>
      >("SELECT pg_backend_pid()::int AS pid, txid_current()::text AS xid");
      return { first: first[0]!, second: second[0]! };
    });
    expect(txProof.first.pid).toBe(txProof.second.pid);
    expect(txProof.first.xid).toBe(txProof.second.xid);

    // Seed a sentinel user row into the isolated ephemeral DB
    await resetIsolatedTestDatabase();
    await prisma.user.create({
      data: {
        email: "guard.sentinel@college.edu",
        name: "Guard Sentinel",
        status: "ACTIVE",
      },
    });
    expect(await prisma.user.count()).toBe(1);

    // Tamper process.env.DATABASE_URL to host :5432, unrelated port, and interchanged shadow URL
    const isolatedDbUrl = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL =
        "postgresql://postgres:postgres@127.0.0.1:5432/magnificate";
      await expect(resetIsolatedTestDatabase()).rejects.toBeInstanceOf(
        TestDatabaseIsolationError
      );

      process.env.DATABASE_URL = activeTarget!.shadowConnectionString;
      await expect(resetIsolatedTestDatabase()).rejects.toBeInstanceOf(
        TestDatabaseIsolationError
      );
    } finally {
      process.env.DATABASE_URL = isolatedDbUrl;
    }

    // Sentinel user row in the isolated DB must still exist because TRUNCATE was blocked
    expect(await prisma.user.count()).toBe(1);

    // Restored isolated target resets cleanly
    await resetIsolatedTestDatabase();
    expect(await prisma.user.count()).toBe(0);
  });

  it("verifies withVerifiedIsolatedPgClient, runIsolatedPrismaMigrateDeploy live shadow refusal, and spawnIsolatedSqlFile connection-bound execution", async () => {
    const prisma = await startIsolatedTestDatabase();
    const activeTarget = getActiveIsolatedTestTarget()!;

    // 1. withVerifiedIsolatedPgClient uses the exact same checked-out PoolClient and releases it cleanly
    const pool = new Pool({
      connectionString: activeTarget.connectionString,
      max: 1,
    });
    try {
      const pidPair = await withVerifiedIsolatedPgClient(
        { pool, targetUrl: activeTarget.connectionString, activeTarget },
        async (client) => {
          const r1 = await client.query<{ pid: number }>(
            "SELECT pg_backend_pid()::int AS pid"
          );
          const r2 = await client.query<{ pid: number }>(
            "SELECT pg_backend_pid()::int AS pid"
          );
          return [r1.rows[0]!.pid, r2.rows[0]!.pid] as const;
        }
      );
      expect(pidPair[0]).toBe(pidPair[1]);
      expect(pool.waitingCount).toBe(0);
    } finally {
      await pool.end();
    }

    // 2. runIsolatedPrismaMigrateDeploy against live primary + shadow refuses forged non-embedded expectation before spawning Prisma CLI
    const nonEmbeddedTarget = createIsolatedTestServerTarget({
      serverName: activeTarget.serverName,
      connectionString: activeTarget.connectionString,
      shadowConnectionString: activeTarget.shadowConnectionString,
      isPrismaDevEmbedded: false,
    });
    await expect(
      runIsolatedPrismaMigrateDeploy({
        databaseUrl: activeTarget.connectionString,
        shadowDatabaseUrl: activeTarget.shadowConnectionString!,
        activeTarget: nonEmbeddedTarget,
      })
    ).rejects.toBeInstanceOf(TestDatabaseIsolationError);

    // 3. spawnIsolatedSqlFile executes on single checked-out PoolClient and aborts before DELETE on live identity mismatch
    await spawnIsolatedSqlFile({
      dbUrl: activeTarget.connectionString,
      sql: `INSERT INTO "PlatformSetting" ("key", "value", "category", "updatedAt") VALUES ('t3_1_guard_probe', '"ok"'::jsonb, 'test', NOW()) ON CONFLICT ("key") DO NOTHING;`,
      activeTarget,
    });

    const setting = await prisma.platformSetting.findUnique({
      where: { key: "t3_1_guard_probe" },
    });
    expect(setting).not.toBeNull();

    await expect(
      spawnIsolatedSqlFile({
        dbUrl: activeTarget.connectionString,
        sql: `DELETE FROM "PlatformSetting" WHERE "key" = 't3_1_guard_probe';`,
        activeTarget: nonEmbeddedTarget,
      })
    ).rejects.toThrow(/\[TestDatabaseIsolationGuard:LIVE_PORT_MISSING\]/);

    const stillPresent = await prisma.platformSetting.findUnique({
      where: { key: "t3_1_guard_probe" },
    });
    expect(stillPresent).not.toBeNull();
  });
});
