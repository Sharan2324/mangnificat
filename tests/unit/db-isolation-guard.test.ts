import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Pool, PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  assertIsolatedShadowDatabaseTarget,
  assertIsolatedTempUploadDir,
  assertIsolatedTestDatabaseTarget,
  buildIsolatedE2EServerEnv,
  buildMinimalIsolatedChildEnv,
  createE2ERunResourceTracker,
  createIsolatedTestServerTarget,
  type IsolatedTestServerTarget,
  LIVE_IDENTITY_SQL,
  NONEXISTENT_DOTENV_SENTINEL_PATH,
  normalizeLoopbackDatabaseUrl,
  type OwnedProcessLike,
  runIsolatedPrismaMigrateDeploy,
  sanitizeAmbientTestEnvironment,
  spawnIsolatedSqlFile,
  TestDatabaseIsolationError,
  UNIT_SENTINEL_DATABASE_URL,
  UNIT_SENTINEL_SHADOW_DATABASE_URL,
  verifyLiveShadowDatabaseIdentity,
  verifyLiveTestDatabaseIdentity,
  withVerifiedIsolatedPgClient,
} from "../setup/db-isolation-guard";
import {
  executeIsolatedTruncateReset,
  resetIsolatedTestDatabase,
  startIsolatedTestDatabase,
} from "../setup/test-db";

const VALID_SERVER_URL =
  "postgresql://postgres:postgres@127.0.0.1:57321/postgres?sslmode=disable";
const VALID_SHADOW_URL =
  "postgresql://postgres:postgres@127.0.0.1:57322/postgres?sslmode=disable";

function makeValidActiveTarget(
  overrides?: Partial<{
    serverName: string;
    connectionString: string;
    shadowConnectionString: string;
    isPrismaDevEmbedded: boolean;
  }>
): IsolatedTestServerTarget {
  return createIsolatedTestServerTarget({
    serverName: overrides?.serverName ?? "magnificate-vitest-99999",
    connectionString: overrides?.connectionString ?? VALID_SERVER_URL,
    shadowConnectionString:
      overrides?.shadowConnectionString ?? VALID_SHADOW_URL,
    isPrismaDevEmbedded: overrides?.isPrismaDevEmbedded ?? true,
  });
}

function expectIsolationErrorCode(
  fn: () => unknown,
  expectedCode: TestDatabaseIsolationError["code"]
) {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(TestDatabaseIsolationError);
  expect((caught as TestDatabaseIsolationError).code).toBe(expectedCode);
  return caught as TestDatabaseIsolationError;
}

async function expectAsyncIsolationErrorCode(
  fn: () => Promise<unknown>,
  expectedCode: TestDatabaseIsolationError["code"]
) {
  let caught: unknown;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(TestDatabaseIsolationError);
  expect((caught as TestDatabaseIsolationError).code).toBe(expectedCode);
  return caught as TestDatabaseIsolationError;
}

describe("T3.1 Mandatory Test Database Isolation Guards & D1–D4 Hardening (Unit)", () => {
  it("1. rejects any magnificate database URL (case-insensitive and URL-encoded) without leaking credentials", () => {
    const activeTarget = makeValidActiveTarget();
    const secretPw = "SuperSecretDbPass_DoNotLeak_99!";

    for (const badDbName of [
      "magnificate",
      "MAGNIFICATE",
      "Magnificate",
      "%6dagnificate",
      "%4d%41%47%4e%49%46%49%43%41%54%45",
    ]) {
      const err = expectIsolationErrorCode(
        () =>
          assertIsolatedTestDatabaseTarget(
            `postgresql://postgres:${secretPw}@127.0.0.1:57321/${badDbName}?sslmode=disable`,
            activeTarget
          ),
        "FORBIDDEN_DATABASE_MAGNIFICATE"
      );
      expect(err.message).not.toContain(secretPw);
    }

    expectIsolationErrorCode(
      () =>
        createIsolatedTestServerTarget({
          serverName: "magnificate-vitest-1234",
          connectionString:
            "postgresql://postgres:postgres@127.0.0.1:57321/magnificate",
          isPrismaDevEmbedded: true,
        }),
      "FORBIDDEN_DATABASE_MAGNIFICATE"
    );
  });

  it("2. rejects PostgreSQL port 5432 and reserved stateful dev ports (51214, 51215)", () => {
    const activeTarget = makeValidActiveTarget();

    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          "postgresql://postgres:postgres@127.0.0.1:5432/postgres?sslmode=disable",
          activeTarget
        ),
      "FORBIDDEN_PORT_5432"
    );

    expectIsolationErrorCode(
      () =>
        createIsolatedTestServerTarget({
          serverName: "magnificate-vitest-1234",
          connectionString:
            "postgresql://postgres:postgres@127.0.0.1:5432/test_db",
          isPrismaDevEmbedded: false,
        }),
      "FORBIDDEN_PORT_5432"
    );

    for (const devPort of [51214, 51215]) {
      expectIsolationErrorCode(
        () =>
          assertIsolatedTestDatabaseTarget(
            `postgresql://postgres:postgres@127.0.0.1:${devPort}/postgres`,
            activeTarget
          ),
        "FORBIDDEN_DEV_PORT"
      );
    }
  });

  it("3. rejects missing or unspecified ports", () => {
    const activeTarget = makeValidActiveTarget();

    for (const missingPortUrl of [
      "postgresql://postgres:postgres@127.0.0.1/postgres",
      "postgresql://postgres:postgres@localhost/postgres?sslmode=disable",
      "postgresql://postgres:postgres@127.0.0.1:/postgres",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(missingPortUrl, activeTarget),
        "MISSING_PORT"
      );
    }
  });

  it("4. rejects non-loopback hosts, IPv6/alternative IP representations, multi-host authorities, and query overrides (D4)", () => {
    const activeTarget = makeValidActiveTarget();

    for (const nonLoopbackUrl of [
      "postgresql://postgres:postgres@0.0.0.0:57321/postgres",
      "postgresql://postgres:postgres@192.168.1.25:57321/postgres",
      "postgresql://postgres:postgres@db.example.com:57321/postgres",
      "postgresql://postgres:postgres@[::1]:57321/postgres",
      "postgresql://postgres:postgres@[::ffff:127.0.0.1]:57321/postgres",
      "postgresql://postgres:postgres@127.1:57321/postgres",
      "postgresql://postgres:postgres@127.0.0.2:57321/postgres",
      "postgresql://postgres:postgres@0177.0.0.1:57321/postgres",
      "postgresql://postgres:postgres@0x7f000001:57321/postgres",
      "postgresql://postgres:postgres@2130706433:57321/postgres",
      "postgresql://postgres:postgres@localhost.:57321/postgres",
      "postgresql://postgres:postgres@%6cocalhost:57321/postgres",
      "postgresql://postgres:postgres@%31%32%37.0.0.1:57321/postgres",
      "postgresql://postgres:postgres@127.0.0.1:57321,db.example.com:5432/postgres",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(nonLoopbackUrl, activeTarget),
        "NON_LOOPBACK_HOST"
      );
    }

    for (const overrideParamUrl of [
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?host=db.prod.internal",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?HOSTADDR=10.0.0.5",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?port=5432",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?dbname=magnificate",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?database=magnificate",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres?service=prod",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(overrideParamUrl, activeTarget),
        "FORBIDDEN_URL_OVERRIDE_PARAM"
      );
    }

    // normalizeLoopbackDatabaseUrl converts ONLY hostname (never userinfo containing "localhost")
    const normalized = normalizeLoopbackDatabaseUrl(
      "postgresql://localhost:localhost@localhost:57321/postgres?sslmode=disable"
    );
    expect(normalized).toBe(
      "postgresql://localhost:localhost@127.0.0.1:57321/postgres?sslmode=disable"
    );
  });

  it("5. rejects malformed encodings, decoded path separators, double-encoding, and ambiguous paths (D4)", () => {
    const activeTarget = makeValidActiveTarget();

    // Decoded '/' or '\' separators inside database name
    for (const sepUrl of [
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%2fadmin",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%2Fmagnificate",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%5cadmin",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%5Cmagnificate",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(sepUrl, activeTarget),
        "DECODED_PATH_SEPARATOR"
      );
    }

    // Malformed percent encoding, double-encoding, and encoded NUL bytes
    for (const badEncodingUrl of [
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%ZZ",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%E0%A4%A",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%",
      "postgresql://postgres:postgres@127.0.0.1:57321/%256dagnificate",
      "postgresql://postgres:postgres@127.0.0.1:57321/%252fpostgres",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%00",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(badEncodingUrl, activeTarget),
        "MALFORMED_URL_ENCODING"
      );
    }

    // Ambiguous multi-segment, dot-segment, trailing-slash, or whitespace-padded paths
    for (const ambiguousPathUrl of [
      "postgresql://postgres:postgres@127.0.0.1:57321//postgres",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres/",
      "postgresql://postgres:postgres@127.0.0.1:57321/a/../postgres",
      "postgresql://postgres:postgres@127.0.0.1:57321/./postgres",
      "postgresql://postgres:postgres@127.0.0.1:57321/.",
      "postgresql://postgres:postgres@127.0.0.1:57321/..",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres\\sub",
      "postgresql://postgres:postgres@127.0.0.1:57321/%20postgres",
      "postgresql://postgres:postgres@127.0.0.1:57321/postgres%0a",
    ]) {
      expectIsolationErrorCode(
        () => assertIsolatedTestDatabaseTarget(ambiguousPathUrl, activeTarget),
        "AMBIGUOUS_DATABASE_PATH"
      );
    }

    // Ambiguous unencoded '@' in authority
    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          "postgresql://postgres:p@ss@127.0.0.1:57321/postgres",
          activeTarget
        ),
      "INVALID_URL_SYNTAX"
    );
  });

  it("6. rejects unrelated ephemeral databases, shadow target mismatches, and primary/shadow interchange (D4)", () => {
    const activeTarget = makeValidActiveTarget();

    expectIsolationErrorCode(
      () => assertIsolatedTestDatabaseTarget(VALID_SERVER_URL, null),
      "NO_ACTIVE_ISOLATED_SERVER"
    );

    expectIsolationErrorCode(
      () =>
        createIsolatedTestServerTarget({
          serverName: "unverified-custom-server",
          connectionString: VALID_SERVER_URL,
          isPrismaDevEmbedded: true,
        }),
      "UNVERIFIED_EPHEMERAL_IDENTITY"
    );

    // Unrelated ephemeral primary port / DB / loopback literal
    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          "postgresql://postgres:postgres@127.0.0.1:58888/postgres?sslmode=disable",
          activeTarget
        ),
      "TARGET_MISMATCH"
    );
    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          "postgresql://postgres:postgres@127.0.0.1:57321/other_ephemeral_db?sslmode=disable",
          activeTarget
        ),
      "TARGET_MISMATCH"
    );
    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          "postgresql://postgres:postgres@localhost:57321/postgres?sslmode=disable",
          activeTarget
        ),
      "TARGET_MISMATCH"
    );

    // Shadow target port/DB mismatch
    expectIsolationErrorCode(
      () =>
        assertIsolatedShadowDatabaseTarget(
          "postgresql://postgres:postgres@127.0.0.1:58999/postgres?sslmode=disable",
          activeTarget
        ),
      "SHADOW_TARGET_MISMATCH"
    );
    expectIsolationErrorCode(
      () =>
        assertIsolatedShadowDatabaseTarget(
          "postgresql://postgres:postgres@127.0.0.1:57322/wrong_shadow?sslmode=disable",
          activeTarget
        ),
      "SHADOW_TARGET_MISMATCH"
    );

    // Missing registered shadow target
    const targetWithoutShadow = createIsolatedTestServerTarget({
      serverName: "magnificate-mig-preserve-1234",
      connectionString: VALID_SERVER_URL,
      isPrismaDevEmbedded: true,
    });
    expectIsolationErrorCode(
      () =>
        assertIsolatedShadowDatabaseTarget(VALID_SHADOW_URL, targetWithoutShadow),
      "MISSING_SHADOW_TARGET"
    );

    // Primary and shadow cannot be identical or interchanged in either direction
    expectIsolationErrorCode(
      () =>
        createIsolatedTestServerTarget({
          serverName: "magnificate-vitest-1234",
          connectionString: VALID_SERVER_URL,
          shadowConnectionString: VALID_SERVER_URL,
          isPrismaDevEmbedded: true,
        }),
      "PRIMARY_SHADOW_INTERCHANGED"
    );
    expectIsolationErrorCode(
      () => assertIsolatedTestDatabaseTarget(VALID_SHADOW_URL, activeTarget),
      "PRIMARY_SHADOW_INTERCHANGED"
    );
    expectIsolationErrorCode(
      () => assertIsolatedShadowDatabaseTarget(VALID_SERVER_URL, activeTarget),
      "PRIMARY_SHADOW_INTERCHANGED"
    );
  });

  it("7. rejects mismatched live identities on both primary and shadow targets and accepts valid isolated targets", async () => {
    const embeddedTarget = makeValidActiveTarget({ isPrismaDevEmbedded: true });
    const tcpTarget = makeValidActiveTarget({ isPrismaDevEmbedded: false });

    await expectAsyncIsolationErrorCode(
      () =>
        verifyLiveTestDatabaseIdentity({
          targetUrl: VALID_SERVER_URL,
          activeTarget: embeddedTarget,
          queryIdentity: async () => [{ db: "magnificate", port: 57321 }],
        }),
      "LIVE_DB_IS_MAGNIFICATE"
    );

    await expectAsyncIsolationErrorCode(
      () =>
        verifyLiveTestDatabaseIdentity({
          targetUrl: VALID_SERVER_URL,
          activeTarget: embeddedTarget,
          queryIdentity: async () => [{ db: "postgres", port: 5432 }],
        }),
      "LIVE_PORT_IS_5432"
    );

    await expectAsyncIsolationErrorCode(
      () =>
        verifyLiveShadowDatabaseIdentity({
          shadowUrl: VALID_SHADOW_URL,
          activeTarget: tcpTarget,
          queryIdentity: async () => [{ db: "postgres", port: 57321 }],
        }),
      "LIVE_PORT_MISMATCH"
    );

    await expectAsyncIsolationErrorCode(
      () =>
        verifyLiveShadowDatabaseIdentity({
          shadowUrl: VALID_SHADOW_URL,
          activeTarget: tcpTarget,
          queryIdentity: async () => [{ db: "postgres", port: null }],
        }),
      "LIVE_PORT_MISSING"
    );

    const verifiedPrimary = await verifyLiveTestDatabaseIdentity({
      targetUrl: VALID_SERVER_URL,
      activeTarget: embeddedTarget,
      queryIdentity: async () => [{ db: "postgres", port: null }],
    });
    expect(verifiedPrimary).toEqual({ db: "postgres", port: null });

    const verifiedShadow = await verifyLiveShadowDatabaseIdentity({
      shadowUrl: VALID_SHADOW_URL,
      activeTarget: tcpTarget,
      queryIdentity: async () => [{ db: "postgres", port: 57322 }],
    });
    expect(verifiedShadow).toEqual({ db: "postgres", port: 57322 });
  });

  it("8. D1: verifies BOTH primary and shadow live identities BEFORE prisma migrate deploy and blocks host env in child process", async () => {
    const tcpTarget = makeValidActiveTarget({ isPrismaDevEmbedded: false });

    // 8a. Primary migration refuses incorrect live database before spawning CLI
    const spawnOnPrimaryFail = vi.fn();
    await expectAsyncIsolationErrorCode(
      () =>
        runIsolatedPrismaMigrateDeploy({
          databaseUrl: VALID_SERVER_URL,
          shadowDatabaseUrl: VALID_SHADOW_URL,
          activeTarget: tcpTarget,
          queryPrimaryIdentity: async () => [{ db: "magnificate", port: 5432 }],
          queryShadowIdentity: async () => [{ db: "postgres", port: 57322 }],
          spawnMigration: spawnOnPrimaryFail,
        }),
      "LIVE_DB_IS_MAGNIFICATE"
    );
    expect(spawnOnPrimaryFail).not.toHaveBeenCalled();

    // 8b. Shadow migration refuses incorrect live database before spawning CLI
    const spawnOnShadowFail = vi.fn();
    await expectAsyncIsolationErrorCode(
      () =>
        runIsolatedPrismaMigrateDeploy({
          databaseUrl: VALID_SERVER_URL,
          shadowDatabaseUrl: VALID_SHADOW_URL,
          activeTarget: tcpTarget,
          queryPrimaryIdentity: async () => [{ db: "postgres", port: 57321 }],
          queryShadowIdentity: async () => [{ db: "magnificate", port: 5432 }],
          spawnMigration: spawnOnShadowFail,
        }),
      "LIVE_DB_IS_MAGNIFICATE"
    );
    expect(spawnOnShadowFail).not.toHaveBeenCalled();

    // 8c. Stopped / inactive isolated server fails closed before spawning CLI
    let activeFlag = true;
    const spawnOnStoppedServer = vi.fn();
    await expectAsyncIsolationErrorCode(
      () =>
        runIsolatedPrismaMigrateDeploy({
          databaseUrl: VALID_SERVER_URL,
          shadowDatabaseUrl: VALID_SHADOW_URL,
          activeTarget: tcpTarget,
          isServerActive: () => activeFlag,
          queryPrimaryIdentity: async () => [{ db: "postgres", port: 57321 }],
          queryShadowIdentity: async () => {
            activeFlag = false; // Server stops mid-preflight
            return [{ db: "postgres", port: 57322 }];
          },
          spawnMigration: spawnOnStoppedServer,
        }),
      "SERVER_NOT_ACTIVE"
    );
    expect(spawnOnStoppedServer).not.toHaveBeenCalled();

    // 8d. Valid preflight spawns migration with ONLY minimal allowlisted child env (no host DB/PG/.env secrets)
    const stepOrder: string[] = [];
    let capturedChildEnv: NodeJS.ProcessEnv | undefined;
    await runIsolatedPrismaMigrateDeploy({
      databaseUrl: VALID_SERVER_URL,
      shadowDatabaseUrl: VALID_SHADOW_URL,
      activeTarget: tcpTarget,
      baseEnv: {
        ...process.env,
        DATABASE_URL: "postgresql://postgres:HostSecret@127.0.0.1:5432/magnificate",
        SHADOW_DATABASE_URL: "postgresql://postgres:HostSecret@127.0.0.1:5432/shadow",
        PGHOST: "db.prod.internal",
        PGPORT: "5432",
        PGDATABASE: "magnificate",
        PGUSER: "postgres",
        PGPASSWORD: "HostSecret",
        PGOPTIONS: "-c statement_timeout=0",
        RESEND_API_KEY: "re_live_secret_token_12345",
        SESSION_SECRET: "prod-session-secret-should-not-leak-to-migrate",
        NODE_OPTIONS: "--require ./untrusted-hook.js",
        DOTENV_CONFIG_OVERRIDE: "true",
      },
      queryPrimaryIdentity: async () => {
        stepOrder.push("1:primaryLiveCheck");
        return [{ db: "postgres", port: 57321 }];
      },
      queryShadowIdentity: async () => {
        stepOrder.push("2:shadowLiveCheck");
        return [{ db: "postgres", port: 57322 }];
      },
      spawnMigration: async ({ env }) => {
        stepOrder.push("3:spawnPrismaMigrateDeploy");
        capturedChildEnv = env;
        return { exitCode: 0, stderr: "" };
      },
    });

    expect(stepOrder).toEqual([
      "1:primaryLiveCheck",
      "2:shadowLiveCheck",
      "3:spawnPrismaMigrateDeploy",
    ]);
    expect(capturedChildEnv?.DATABASE_URL).toBe(VALID_SERVER_URL);
    expect(capturedChildEnv?.SHADOW_DATABASE_URL).toBe(VALID_SHADOW_URL);
    expect(capturedChildEnv?.DOTENV_CONFIG_PATH).toBe(
      NONEXISTENT_DOTENV_SENTINEL_PATH
    );
    expect(capturedChildEnv?.DOTENV_CONFIG_OVERRIDE).toBe("false");
    expect(capturedChildEnv?.PGHOST).toBeUndefined();
    expect(capturedChildEnv?.PGPORT).toBeUndefined();
    expect(capturedChildEnv?.PGDATABASE).toBeUndefined();
    expect(capturedChildEnv?.PGPASSWORD).toBeUndefined();
    expect(capturedChildEnv?.PGOPTIONS).toBeUndefined();
    expect(capturedChildEnv?.RESEND_API_KEY).toBeUndefined();
    expect(capturedChildEnv?.SESSION_SECRET).toBeUndefined();
    expect(capturedChildEnv?.NODE_OPTIONS).toBeUndefined();

    // 8e. Live child Node process running `require("dotenv/config")` cannot load workspace `.env`
    const childProbeEnv = buildMinimalIsolatedChildEnv(process.env, {
      NODE_ENV: "test",
      DATABASE_URL: VALID_SERVER_URL,
      SHADOW_DATABASE_URL: VALID_SHADOW_URL,
    });
    const probeJson = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          "-e",
          'require("dotenv/config"); process.stdout.write(JSON.stringify({ db: process.env.DATABASE_URL, shadow: process.env.SHADOW_DATABASE_URL, pghost: process.env.PGHOST ?? null, pgport: process.env.PGPORT ?? null }));',
        ],
        { stdio: ["ignore", "pipe", "pipe"], shell: false, env: childProbeEnv }
      );
      let out = "";
      child.stdout.on("data", (d) => {
        out += String(d);
      });
      child.on("error", reject);
      child.on("exit", (code) => {
        if (code === 0) resolve(out);
        else reject(new Error(`Probe exited with ${code}`));
      });
    });
    expect(JSON.parse(probeJson)).toEqual({
      db: VALID_SERVER_URL,
      shadow: VALID_SHADOW_URL,
      pghost: null,
      pgport: null,
    });
  });

  it("9. D2: binds identity verification and destructive SQL to the exact same checked-out connection and aborts on query failure", async () => {
    const activeTarget = makeValidActiveTarget({ isPrismaDevEmbedded: false });

    // 9a. withVerifiedIsolatedPgClient checks out ONE PoolClient, runs both queries on it, and releases it
    const clientLog: Array<{ clientId: string; sql: string }> = [];
    const releaseSpyA = vi.fn();
    const releaseSpyB = vi.fn();
    let connectCount = 0;

    const mockClientA = {
      query: vi.fn(async (sql: string) => {
        clientLog.push({ clientId: "client-A", sql: sql.trim() });
        if (sql === LIVE_IDENTITY_SQL) {
          return { rows: [{ db: "postgres", port: 57321 }] };
        }
        return { rows: [] };
      }),
      release: releaseSpyA,
    } as unknown as PoolClient;

    const mockClientB = {
      query: vi.fn(async (sql: string) => {
        clientLog.push({ clientId: "client-B", sql: sql.trim() });
        return { rows: [] };
      }),
      release: releaseSpyB,
    } as unknown as PoolClient;

    const mockPool = {
      connect: vi.fn(async () => {
        connectCount += 1;
        return connectCount === 1 ? mockClientA : mockClientB;
      }),
    } as unknown as Pool;

    await withVerifiedIsolatedPgClient(
      { pool: mockPool, targetUrl: VALID_SERVER_URL, activeTarget },
      async (checkedOutClient) => {
        expect(checkedOutClient).toBe(mockClientA);
        await checkedOutClient.query('TRUNCATE TABLE "User" CASCADE');
      }
    );

    expect(mockPool.connect).toHaveBeenCalledTimes(1);
    expect(clientLog).toEqual([
      { clientId: "client-A", sql: LIVE_IDENTITY_SQL },
      { clientId: "client-A", sql: 'TRUNCATE TABLE "User" CASCADE' },
    ]);
    expect(releaseSpyA).toHaveBeenCalledTimes(1);
    expect(releaseSpyA).toHaveBeenCalledWith(undefined);
    expect(releaseSpyB).not.toHaveBeenCalled();

    // 9b. Identity-query failure / connection error aborts BEFORE destructive SQL and releases PoolClient with error
    const releaseOnFail = vi.fn();
    const destructiveWorkSpy = vi.fn();
    const failingClient = {
      query: vi.fn(async () => {
        throw new Error("simulated socket read timeout on identity query");
      }),
      release: releaseOnFail,
    } as unknown as PoolClient;
    const failingPool = {
      connect: vi.fn(async () => failingClient),
    } as unknown as Pool;

    await expect(
      withVerifiedIsolatedPgClient(
        { pool: failingPool, targetUrl: VALID_SERVER_URL, activeTarget },
        destructiveWorkSpy
      )
    ).rejects.toThrow("simulated socket read timeout on identity query");
    expect(destructiveWorkSpy).not.toHaveBeenCalled();
    expect(releaseOnFail).toHaveBeenCalledTimes(1);
    expect(releaseOnFail.mock.calls[0]?.[0]).toBeInstanceOf(Error);

    // 9c. executeIsolatedTruncateReset runs identity + TRUNCATE + TreeConfiguration inside ONE connection-bound scope
    const txSessionEvents: Array<{ sessionId: string; step: string }> = [];
    await executeIsolatedTruncateReset({
      databaseUrl: VALID_SERVER_URL,
      activeTarget,
      runConnectionBound: async (work) => {
        const pinnedSessionId = "tx-conn-1";
        return work({
          queryIdentity: async () => {
            txSessionEvents.push({
              sessionId: pinnedSessionId,
              step: "1:verifyLiveIdentity",
            });
            return [{ db: "postgres", port: 57321 }];
          },
          executeRaw: async (sql) => {
            txSessionEvents.push({
              sessionId: pinnedSessionId,
              step: sql.includes("TRUNCATE TABLE")
                ? "3:TRUNCATE"
                : "4:RESET_TREE_CONFIG",
            });
          },
        });
      },
      onBeforeTruncate: () => {
        txSessionEvents.push({
          sessionId: "tx-conn-1",
          step: "2:clearDevMailbox",
        });
      },
    });
    expect(txSessionEvents).toEqual([
      { sessionId: "tx-conn-1", step: "1:verifyLiveIdentity" },
      { sessionId: "tx-conn-1", step: "2:clearDevMailbox" },
      { sessionId: "tx-conn-1", step: "3:TRUNCATE" },
      { sessionId: "tx-conn-1", step: "4:RESET_TREE_CONFIG" },
    ]);

    // 9d. Identity failure inside connection-bound scope aborts BEFORE TRUNCATE
    const abortedExecSpy = vi.fn();
    await expectAsyncIsolationErrorCode(
      () =>
        executeIsolatedTruncateReset({
          databaseUrl: VALID_SERVER_URL,
          activeTarget,
          runConnectionBound: (work) =>
            work({
              queryIdentity: async () => [{ db: "magnificate", port: 5432 }],
              executeRaw: abortedExecSpy,
            }),
        }),
      "LIVE_DB_IS_MAGNIFICATE"
    );
    expect(abortedExecSpy).not.toHaveBeenCalled();

    // 9e. spawnIsolatedSqlFile rejects forbidden target synchronously
    expectIsolationErrorCode(
      () =>
        spawnIsolatedSqlFile({
          dbUrl: "postgresql://postgres:postgres@127.0.0.1:5432/magnificate",
          sql: 'DROP TABLE "User";',
          activeTarget,
        }),
      "FORBIDDEN_PORT_5432"
    );
  });

  it("10. prevents ambient host DATABASE_URL, SHADOW_DATABASE_URL, or PG* vars from becoming the test target", async () => {
    expect(process.env.DATABASE_URL).toBe(UNIT_SENTINEL_DATABASE_URL);
    expect(process.env.SHADOW_DATABASE_URL).toBe(
      UNIT_SENTINEL_SHADOW_DATABASE_URL
    );

    const mockEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      DATABASE_URL:
        "postgresql://postgres:HostSecret@127.0.0.1:5432/magnificate",
      SHADOW_DATABASE_URL:
        "postgresql://postgres:HostSecret@127.0.0.1:5432/magnificate_shadow",
      PGHOST: "127.0.0.1",
      PGPORT: "5432",
      PGDATABASE: "magnificate",
      PGUSER: "postgres",
      PGPASSWORD: "HostSecret",
    };

    sanitizeAmbientTestEnvironment(mockEnv);
    expect(mockEnv.DATABASE_URL).toBe(UNIT_SENTINEL_DATABASE_URL);
    expect(mockEnv.SHADOW_DATABASE_URL).toBe(UNIT_SENTINEL_SHADOW_DATABASE_URL);
    expect(mockEnv.DOTENV_CONFIG_PATH).toBe(NONEXISTENT_DOTENV_SENTINEL_PATH);
    expect(mockEnv.PGHOST).toBeUndefined();
    expect(mockEnv.PGPORT).toBeUndefined();
    expect(mockEnv.PGDATABASE).toBeUndefined();

    const activeTarget = makeValidActiveTarget();
    expectIsolationErrorCode(
      () =>
        assertIsolatedTestDatabaseTarget(
          UNIT_SENTINEL_DATABASE_URL,
          activeTarget
        ),
      "UNIT_SENTINEL_TARGET"
    );

    const prevDbUrl = process.env.DATABASE_URL;
    try {
      process.env.DATABASE_URL =
        "postgresql://postgres:HostSecret@127.0.0.1:5432/magnificate";
      await expectAsyncIsolationErrorCode(
        () => startIsolatedTestDatabase(),
        "FORBIDDEN_PORT_5432"
      );
      await expectAsyncIsolationErrorCode(
        () => resetIsolatedTestDatabase(),
        "FORBIDDEN_PORT_5432"
      );
    } finally {
      process.env.DATABASE_URL = prevDbUrl;
    }
  });

  it("11. D3: cleans up temp upload dir on partial E2E DB startup, preserves pre-existing .next-e2e, never kills unrelated PIDs, and never masks original errors", async () => {
    const sandboxTmpRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "magnificate-d3-test-")
    );

    try {
      // 11a. Partial E2E DB startup failure cleans up created upload dir & preserves original error
      const trackerPartial = createE2ERunResourceTracker({
        tempRoot: sandboxTmpRoot,
      });
      let createdUploadDir = "";
      const bootFailure = new Error("simulated startPrismaDevServer failure");

      await expect(
        (async () => {
          try {
            createdUploadDir = trackerPartial.createOwnedTempUploadDir();
            expect(fs.existsSync(createdUploadDir)).toBe(true);
            throw bootFailure;
          } finally {
            await trackerPartial.cleanup();
          }
        })()
      ).rejects.toBe(bootFailure);

      expect(createdUploadDir).not.toBe("");
      expect(fs.existsSync(createdUploadDir)).toBe(false);

      // 11b. Pre-existing `.next-e2e` directory is NEVER deleted
      const preExistingNextE2E = path.join(sandboxTmpRoot, "preexisting-next-e2e");
      fs.mkdirSync(preExistingNextE2E, { recursive: true });
      const markerFile = path.join(preExistingNextE2E, "KEEP_ME.txt");
      fs.writeFileSync(markerFile, "pre-existing build artifact", "utf8");

      const terminatedPids: number[] = [];
      const trackerPreserve = createE2ERunResourceTracker({
        tempRoot: sandboxTmpRoot,
        terminateProcess: async (proc) => {
          if (proc.pid !== undefined) terminatedPids.push(proc.pid);
        },
      });

      const prep = trackerPreserve.prepareOwnedNextDistDir(preExistingNextE2E);
      expect(prep.ownedByCurrentRun).toBe(false);

      // Register active owned child (PID 444444)
      const activeOwnedChild: OwnedProcessLike = {
        pid: 444444,
        exitCode: null,
        signalCode: null,
        kill: () => true,
        once: () => activeOwnedChild,
      };
      trackerPreserve.registerOwnedNextProcess(activeOwnedChild);
      await trackerPreserve.cleanup();

      expect(fs.existsSync(markerFile)).toBe(true);
      expect(terminatedPids).toEqual([444444]);

      // 11c. Unrelated PIDs (process.pid, process.ppid, invalid PID) and already-exited processes are NEVER terminated
      const rogueKillAttempts: number[] = [];
      const makeTracker = () =>
        createE2ERunResourceTracker({
          tempRoot: sandboxTmpRoot,
          terminateProcess: async (proc) => {
            if (proc.pid !== undefined) rogueKillAttempts.push(proc.pid);
          },
        });

      // Self PID rejected
      const tSelf = makeTracker();
      tSelf.registerOwnedNextProcess({
        pid: process.pid,
        exitCode: null,
        signalCode: null,
        kill: () => true,
        once: () => undefined,
      });
      await tSelf.cleanup();

      // Parent PID rejected
      const tParent = makeTracker();
      tParent.registerOwnedNextProcess({
        pid: process.ppid,
        exitCode: null,
        signalCode: null,
        kill: () => true,
        once: () => undefined,
      });
      await tParent.cleanup();

      // Already-exited process rejected (protects against recycled OS PIDs)
      let exitCallback: (() => void) | undefined;
      const exitedChild: OwnedProcessLike = {
        pid: 555555,
        exitCode: null,
        signalCode: null,
        kill: () => true,
        once: (_ev, cb) => {
          exitCallback = cb;
          return exitedChild;
        },
      };
      const tExited = makeTracker();
      tExited.registerOwnedNextProcess(exitedChild);
      exitCallback?.(); // Child exits naturally before cleanup
      await tExited.cleanup();

      expect(rogueKillAttempts).toEqual([]);

      // 11d. Cleanup errors never replace or mask the original test/startup failure
      const primaryTestFailure = new Error("original E2E assertion failure");
      const trackerCleanupErr = createE2ERunResourceTracker({
        tempRoot: sandboxTmpRoot,
        rmPath: async () => {
          throw new Error("simulated EBUSY during cleanup");
        },
      });
      let leakedTempForErrCheck = "";

      await expect(
        (async () => {
          try {
            leakedTempForErrCheck = trackerCleanupErr.createOwnedTempUploadDir();
            throw primaryTestFailure;
          } finally {
            await trackerCleanupErr.cleanup();
          }
        })()
      ).rejects.toBe(primaryTestFailure);
      expect(trackerCleanupErr.getCleanupErrors()).toHaveLength(1);
      if (leakedTempForErrCheck) {
        fs.rmSync(leakedTempForErrCheck, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(sandboxTmpRoot, { recursive: true, force: true });
    }
  });

  it("12. enforces E2E isolated database, shadow target match, DB_POOL_MAX=1, and temporary upload directory under os.tmpdir()", () => {
    const e2eTarget = createIsolatedTestServerTarget({
      serverName: "magnificate-e2e-42424",
      connectionString: VALID_SERVER_URL,
      shadowConnectionString: VALID_SHADOW_URL,
      isPrismaDevEmbedded: true,
    });
    const validTmpUploadDir = path.join(
      os.tmpdir(),
      "magnificate-e2e-uploads-unit-check"
    );

    const env = buildIsolatedE2EServerEnv({
      baseEnv: {
        NODE_ENV: "development",
        DATABASE_URL: "postgresql://postgres:secret@127.0.0.1:5432/magnificate",
        PGHOST: "prod.db.internal",
        PGPORT: "5432",
        PGDATABASE: "magnificate",
      },
      activeTarget: e2eTarget,
      shadowDatabaseUrl: VALID_SHADOW_URL,
      baseUrl: "http://127.0.0.1:3100",
      uploadDir: validTmpUploadDir,
    });

    expect(env.DATABASE_URL).toBe(VALID_SERVER_URL);
    expect(env.SHADOW_DATABASE_URL).toBe(VALID_SHADOW_URL);
    expect(env.DB_POOL_MAX).toBe("1");
    expect(env.LOCAL_UPLOAD_DIR).toBe(path.resolve(validTmpUploadDir));
    expect(env.PGHOST).toBeUndefined();
    expect(env.PGPORT).toBeUndefined();
    expect(env.PGDATABASE).toBeUndefined();

    expectIsolationErrorCode(
      () => assertIsolatedTempUploadDir(path.join("storage", "e2e-uploads")),
      "UNSAFE_E2E_UPLOAD_DIR"
    );

    // Mismatched shadow port in E2E env rejected
    expectIsolationErrorCode(
      () =>
        buildIsolatedE2EServerEnv({
          baseEnv: {},
          activeTarget: e2eTarget,
          shadowDatabaseUrl:
            "postgresql://postgres:postgres@127.0.0.1:59900/postgres?sslmode=disable",
          baseUrl: "http://127.0.0.1:3100",
          uploadDir: validTmpUploadDir,
        }),
      "SHADOW_TARGET_MISMATCH"
    );
  });
});
