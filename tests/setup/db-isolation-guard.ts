import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client, type Pool, type PoolClient } from "pg";

export const ALLOWED_LOOPBACK_HOSTS: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "localhost",
]);

/**
 * Port 5432 is standard PostgreSQL; ports 51214/51215 are used by stateful
 * local `npm run db:dev` (`scripts/dev-db.ts`). None may ever be targeted by
 * automated test migrations, seeds, resets, or TRUNCATE operations.
 */
export const FORBIDDEN_TEST_PORTS: ReadonlySet<number> = new Set([
  5432,
  51214,
  51215,
]);

/**
 * Dead loopback sentinel ports assigned to ambient `process.env` during Vitest
 * setup so non-DB unit tests never inherit host `.env` URLs and `dotenv/config`
 * cannot populate host URLs. These sentinels are rejected by
 * `assertIsolatedTestDatabaseTarget` if any DB operation runs without starting
 * an isolated `@prisma/dev` server first.
 */
export const UNIT_SENTINEL_PORTS: ReadonlySet<number> = new Set([59997, 59998]);

export const UNIT_SENTINEL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:59998/isolated_unit_no_db?sslmode=disable";

export const UNIT_SENTINEL_SHADOW_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:59997/isolated_unit_shadow_no_db?sslmode=disable";

/**
 * Non-existent `.env` path injected via `DOTENV_CONFIG_PATH` in sanitized test
 * and child environments so `import "dotenv/config"` (`dotenv@18.x`) never
 * reads the workspace `.env` file from disk.
 */
export const NONEXISTENT_DOTENV_SENTINEL_PATH = path.join(
  os.tmpdir(),
  "__magnificate_isolated_no_dotenv__.env"
);

export const FORBIDDEN_DATABASE_NAMES: ReadonlySet<string> = new Set([
  "magnificate",
  "production",
  "staging",
]);

export const ISOLATED_SERVER_NAME_PATTERN =
  /^magnificate-(?:vitest|e2e|mig-preserve|fresh-seed|seed-verify|test)-[A-Za-z0-9_-]+$/;

const FORBIDDEN_URL_OVERRIDE_PARAMS = [
  "host",
  "hostaddr",
  "port",
  "dbname",
  "database",
  "service",
] as const;

const AMBIENT_PG_ENV_VARS = [
  "PGHOST",
  "PGHOSTADDR",
  "PGPORT",
  "PGDATABASE",
  "PGUSER",
  "PGPASSWORD",
  "PGSERVICE",
  "PGSSLMODE",
  "PGOPTIONS",
  "PGAPPNAME",
  "PGCONNECT_TIMEOUT",
] as const;

const SAFE_OS_CHILD_ENV_KEYS: ReadonlySet<string> = new Set([
  "path",
  "pathext",
  "systemroot",
  "windir",
  "comspec",
  "temp",
  "tmp",
  "tmpdir",
  "home",
  "userprofile",
  "homedrive",
  "homepath",
  "localappdata",
  "appdata",
  "programdata",
  "programfiles",
  "programfiles(x86)",
  "commonprogramfiles",
  "commonprogramfiles(x86)",
  "number_of_processors",
  "processor_architecture",
  "os",
  "lang",
  "lc_all",
  "tz",
]);

export const LIVE_IDENTITY_SQL =
  "SELECT current_database() AS db, inet_server_port() AS port";

export type TestDatabaseIsolationErrorCode =
  | "MISSING_TARGET_URL"
  | "INVALID_URL_SYNTAX"
  | "MALFORMED_URL_ENCODING"
  | "UNSUPPORTED_PROTOCOL"
  | "FORBIDDEN_URL_OVERRIDE_PARAM"
  | "NON_LOOPBACK_HOST"
  | "MISSING_PORT"
  | "INVALID_PORT_RANGE"
  | "FORBIDDEN_PORT_5432"
  | "FORBIDDEN_DEV_PORT"
  | "UNIT_SENTINEL_TARGET"
  | "MISSING_DATABASE_NAME"
  | "AMBIGUOUS_DATABASE_PATH"
  | "DECODED_PATH_SEPARATOR"
  | "FORBIDDEN_DATABASE_MAGNIFICATE"
  | "FORBIDDEN_DATABASE_NAME"
  | "NO_ACTIVE_ISOLATED_SERVER"
  | "SERVER_NOT_ACTIVE"
  | "UNVERIFIED_EPHEMERAL_IDENTITY"
  | "TARGET_MISMATCH"
  | "MISSING_SHADOW_TARGET"
  | "SHADOW_TARGET_MISMATCH"
  | "PRIMARY_SHADOW_INTERCHANGED"
  | "EMPTY_LIVE_IDENTITY"
  | "INVALID_LIVE_IDENTITY"
  | "LIVE_DB_IS_MAGNIFICATE"
  | "LIVE_DB_FORBIDDEN"
  | "LIVE_DB_MISMATCH"
  | "LIVE_PORT_IS_5432"
  | "LIVE_PORT_FORBIDDEN"
  | "LIVE_PORT_MISSING"
  | "LIVE_PORT_MISMATCH"
  | "UNSAFE_E2E_UPLOAD_DIR";

export class TestDatabaseIsolationError extends Error {
  readonly code: TestDatabaseIsolationErrorCode;

  constructor(code: TestDatabaseIsolationErrorCode, message: string) {
    super(`[TestDatabaseIsolationGuard:${code}] ${message}`);
    this.name = "TestDatabaseIsolationError";
    this.code = code;
  }
}

export interface ParsedDatabaseEndpoint {
  readonly protocol: "postgresql:" | "postgres:";
  readonly hostname: "127.0.0.1" | "localhost";
  readonly canonicalHostname: "127.0.0.1";
  readonly port: number;
  readonly databaseName: string;
  readonly redactedTarget: string;
}

export interface IsolatedTestServerTarget {
  readonly serverName: string;
  readonly connectionString: string;
  readonly shadowConnectionString?: string;
  readonly hostname: "127.0.0.1" | "localhost";
  readonly canonicalHostname: "127.0.0.1";
  readonly port: number;
  readonly databaseName: string;
  readonly shadowHostname?: "127.0.0.1" | "localhost";
  readonly shadowCanonicalHostname?: "127.0.0.1";
  readonly shadowPort?: number;
  readonly shadowDatabaseName?: string;
  readonly isPrismaDevEmbedded: boolean;
}

export interface LiveDatabaseIdentityRow {
  db: unknown;
  port: unknown;
}

export interface VerifiedLiveDatabaseIdentity {
  readonly db: string;
  readonly port: number | null;
}

interface RawUriComponents {
  authority: string;
  hostPort: string;
  rawPath: string;
}

function extractRawUriComponents(
  trimmedUrl: string,
  label: string
): RawUriComponents {
  const match = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/.exec(
    trimmedUrl
  );
  if (!match) {
    throw new TestDatabaseIsolationError(
      "INVALID_URL_SYNTAX",
      `${label} is not a valid PostgreSQL URI.`
    );
  }

  const authority = match[2] ?? "";
  const rawPath = match[3] ?? "";

  const firstAt = authority.indexOf("@");
  const lastAt = authority.lastIndexOf("@");
  if (firstAt !== lastAt) {
    throw new TestDatabaseIsolationError(
      "INVALID_URL_SYNTAX",
      `${label} contains ambiguous unencoded '@' characters in authority.`
    );
  }

  const hostPort = lastAt >= 0 ? authority.slice(lastAt + 1) : authority;
  return { authority, hostPort, rawPath };
}

export function parseAndValidateDatabaseEndpoint(
  rawUrl: string | undefined,
  label = "DATABASE_URL",
  options?: { allowUnitSentinel?: boolean }
): ParsedDatabaseEndpoint {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    throw new TestDatabaseIsolationError(
      "MISSING_TARGET_URL",
      `${label} is missing or empty; isolated test database target is required.`
    );
  }

  const trimmed = rawUrl.trim();
  if (/[\x00-\x20\x7f]/.test(trimmed)) {
    throw new TestDatabaseIsolationError(
      "INVALID_URL_SYNTAX",
      `${label} must not contain whitespace or control characters.`
    );
  }

  if (/%00/i.test(trimmed)) {
    throw new TestDatabaseIsolationError(
      "MALFORMED_URL_ENCODING",
      `${label} must not contain percent-encoded NUL bytes.`
    );
  }

  const { hostPort, rawPath: unparsedPath } = extractRawUriComponents(
    trimmed,
    label
  );

  if (
    hostPort.length === 0 ||
    hostPort.includes(",") ||
    hostPort.includes("[") ||
    hostPort.includes("]") ||
    hostPort.includes("%")
  ) {
    throw new TestDatabaseIsolationError(
      "NON_LOOPBACK_HOST",
      `${label} must specify a literal IPv4 loopback (127.0.0.1) or localhost authority without IPv6, multi-host, or percent-encoded hostnames.`
    );
  }

  const colonIndex = hostPort.indexOf(":");
  const lastColonIndex = hostPort.lastIndexOf(":");
  if (colonIndex < 0) {
    throw new TestDatabaseIsolationError(
      "MISSING_PORT",
      `${label} must explicitly specify an ephemeral non-5432 port.`
    );
  }
  if (colonIndex !== lastColonIndex) {
    throw new TestDatabaseIsolationError(
      "NON_LOOPBACK_HOST",
      `${label} contains an invalid host:port authority.`
    );
  }

  const rawHostLiteral = hostPort.slice(0, colonIndex).toLowerCase();
  const rawPortLiteral = hostPort.slice(colonIndex + 1);

  if (!ALLOWED_LOOPBACK_HOSTS.has(rawHostLiteral)) {
    throw new TestDatabaseIsolationError(
      "NON_LOOPBACK_HOST",
      `${label} hostname "${rawHostLiteral || "<empty>"}" is forbidden; only loopback hosts (127.0.0.1, localhost) are permitted.`
    );
  }

  if (rawPortLiteral.length === 0) {
    throw new TestDatabaseIsolationError(
      "MISSING_PORT",
      `${label} must explicitly specify an ephemeral non-5432 port.`
    );
  }

  // Inspect raw path BEFORE `new URL()` collapses dot segments (`/.`, `/..`, `//`)
  if (unparsedPath.length === 0 || unparsedPath === "/") {
    throw new TestDatabaseIsolationError(
      "MISSING_DATABASE_NAME",
      `${label} must specify a database name in the URL path.`
    );
  }

  if (
    !unparsedPath.startsWith("/") ||
    unparsedPath.startsWith("//") ||
    unparsedPath.endsWith("/") ||
    unparsedPath.includes("\\") ||
    unparsedPath.slice(1).includes("/")
  ) {
    throw new TestDatabaseIsolationError(
      "AMBIGUOUS_DATABASE_PATH",
      `${label} path is ambiguous or contains multiple/trailing slash segments.`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TestDatabaseIsolationError(
      "INVALID_URL_SYNTAX",
      `${label} is not a valid PostgreSQL URI.`
    );
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new TestDatabaseIsolationError(
      "UNSUPPORTED_PROTOCOL",
      `${label} must use postgresql:// or postgres:// protocol (got "${parsed.protocol}").`
    );
  }

  for (const param of FORBIDDEN_URL_OVERRIDE_PARAMS) {
    for (const key of parsed.searchParams.keys()) {
      if (key.toLowerCase() === param) {
        throw new TestDatabaseIsolationError(
          "FORBIDDEN_URL_OVERRIDE_PARAM",
          `${label} must not override connection routing via query parameter "${key}".`
        );
      }
    }
  }

  const hostname = parsed.hostname.trim().toLowerCase();
  if (hostname !== "127.0.0.1" && hostname !== "localhost") {
    throw new TestDatabaseIsolationError(
      "NON_LOOPBACK_HOST",
      `${label} hostname "${hostname || "<empty>"}" is forbidden; only loopback hosts (127.0.0.1, localhost) are permitted.`
    );
  }

  if (!/^\d+$/.test(rawPortLiteral) || parsed.port !== rawPortLiteral) {
    throw new TestDatabaseIsolationError(
      "INVALID_PORT_RANGE",
      `${label} port "${rawPortLiteral}" is not a valid numeric TCP port.`
    );
  }

  const port = Number(rawPortLiteral);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new TestDatabaseIsolationError(
      "INVALID_PORT_RANGE",
      `${label} port ${port} must be an unprivileged TCP port in range 1024..65535.`
    );
  }

  if (port === 5432) {
    throw new TestDatabaseIsolationError(
      "FORBIDDEN_PORT_5432",
      `${label} targets PostgreSQL port 5432, which is strictly forbidden for test operations.`
    );
  }

  if (FORBIDDEN_TEST_PORTS.has(port)) {
    throw new TestDatabaseIsolationError(
      "FORBIDDEN_DEV_PORT",
      `${label} targets reserved local dev port ${port}, which is forbidden for isolated test operations.`
    );
  }

  if (!options?.allowUnitSentinel && UNIT_SENTINEL_PORTS.has(port)) {
    throw new TestDatabaseIsolationError(
      "UNIT_SENTINEL_TARGET",
      `${label} still points to the non-DB unit-test sentinel port ${port}; call startIsolatedTestDatabase() first.`
    );
  }

  const rawDbSegment = unparsedPath.slice(1);
  let decodedDb: string;
  try {
    decodedDb = decodeURIComponent(rawDbSegment);
  } catch {
    throw new TestDatabaseIsolationError(
      "MALFORMED_URL_ENCODING",
      `${label} contains malformed percent-encoding in the database name.`
    );
  }

  if (decodedDb.includes("/") || decodedDb.includes("\\")) {
    throw new TestDatabaseIsolationError(
      "DECODED_PATH_SEPARATOR",
      `${label} database name must not contain encoded path separators.`
    );
  }

  if (decodedDb.includes("%")) {
    throw new TestDatabaseIsolationError(
      "MALFORMED_URL_ENCODING",
      `${label} database name must not contain double-encoded percent sequences.`
    );
  }

  if (
    decodedDb.length === 0 ||
    decodedDb !== decodedDb.trim() ||
    /[\x00-\x20\x7f]/.test(decodedDb) ||
    decodedDb === "." ||
    decodedDb === ".."
  ) {
    throw new TestDatabaseIsolationError(
      "AMBIGUOUS_DATABASE_PATH",
      `${label} contains an invalid, dot-segment, or whitespace-padded database name.`
    );
  }

  const lowerDb = decodedDb.toLowerCase();
  if (lowerDb === "magnificate") {
    throw new TestDatabaseIsolationError(
      "FORBIDDEN_DATABASE_MAGNIFICATE",
      `${label} targets database "${decodedDb}", which is strictly forbidden.`
    );
  }

  if (FORBIDDEN_DATABASE_NAMES.has(lowerDb)) {
    throw new TestDatabaseIsolationError(
      "FORBIDDEN_DATABASE_NAME",
      `${label} targets protected database "${decodedDb}", which is strictly forbidden.`
    );
  }

  return Object.freeze({
    protocol: parsed.protocol,
    hostname,
    canonicalHostname: "127.0.0.1",
    port,
    databaseName: decodedDb,
    redactedTarget: `${parsed.protocol}//${hostname}:${port}/${decodedDb}`,
  });
}

/**
 * Safely normalizes `localhost` to `127.0.0.1` on the parsed URL hostname only
 * (never mutating credentials or path segments via string `.replace()`).
 */
export function normalizeLoopbackDatabaseUrl(
  rawUrl: string,
  label = "connectionString"
): string {
  parseAndValidateDatabaseEndpoint(rawUrl, label);
  const parsed = new URL(rawUrl.trim());
  if (parsed.hostname.toLowerCase() === "localhost") {
    parsed.hostname = "127.0.0.1";
  }
  return parsed.toString();
}

export function createIsolatedTestServerTarget(input: {
  serverName: string;
  connectionString: string;
  shadowConnectionString?: string;
  isPrismaDevEmbedded: boolean;
}): IsolatedTestServerTarget {
  const serverName = input.serverName?.trim() ?? "";
  if (!ISOLATED_SERVER_NAME_PATTERN.test(serverName)) {
    throw new TestDatabaseIsolationError(
      "UNVERIFIED_EPHEMERAL_IDENTITY",
      `Server name "${serverName || "<empty>"}" lacks verified isolated ephemeral test identity.`
    );
  }

  const mainEndpoint = parseAndValidateDatabaseEndpoint(
    input.connectionString,
    "activeServer.database.connectionString"
  );

  let shadowHostname: "127.0.0.1" | "localhost" | undefined;
  let shadowCanonicalHostname: "127.0.0.1" | undefined;
  let shadowPort: number | undefined;
  let shadowDatabaseName: string | undefined;

  if (input.shadowConnectionString !== undefined) {
    const shadowEndpoint = parseAndValidateDatabaseEndpoint(
      input.shadowConnectionString,
      "activeServer.shadowDatabase.connectionString"
    );

    if (
      shadowEndpoint.canonicalHostname === mainEndpoint.canonicalHostname &&
      shadowEndpoint.port === mainEndpoint.port &&
      shadowEndpoint.databaseName === mainEndpoint.databaseName
    ) {
      throw new TestDatabaseIsolationError(
        "PRIMARY_SHADOW_INTERCHANGED",
        "Primary and shadow test databases must not resolve to the same endpoint."
      );
    }

    shadowHostname = shadowEndpoint.hostname;
    shadowCanonicalHostname = shadowEndpoint.canonicalHostname;
    shadowPort = shadowEndpoint.port;
    shadowDatabaseName = shadowEndpoint.databaseName;
  }

  return Object.freeze({
    serverName,
    connectionString: input.connectionString.trim(),
    shadowConnectionString: input.shadowConnectionString?.trim(),
    hostname: mainEndpoint.hostname,
    canonicalHostname: mainEndpoint.canonicalHostname,
    port: mainEndpoint.port,
    databaseName: mainEndpoint.databaseName,
    shadowHostname,
    shadowCanonicalHostname,
    shadowPort,
    shadowDatabaseName,
    isPrismaDevEmbedded: Boolean(input.isPrismaDevEmbedded),
  });
}

function assertVerifiedActiveTargetObject(
  activeTarget: IsolatedTestServerTarget | null | undefined,
  redactedEndpoint: string
): IsolatedTestServerTarget {
  if (!activeTarget) {
    throw new TestDatabaseIsolationError(
      "NO_ACTIVE_ISOLATED_SERVER",
      `Refusing database operation on ${redactedEndpoint}: no isolated ephemeral test server is currently active.`
    );
  }

  if (
    typeof activeTarget.serverName !== "string" ||
    !ISOLATED_SERVER_NAME_PATTERN.test(activeTarget.serverName)
  ) {
    throw new TestDatabaseIsolationError(
      "UNVERIFIED_EPHEMERAL_IDENTITY",
      `Refusing database operation on ${redactedEndpoint}: active target lacks verified ephemeral server identity.`
    );
  }

  return activeTarget;
}

/**
 * Validates that `targetUrl` is a safe loopback non-5432 non-`magnificate`
 * PostgreSQL URL, is not interchanged with the shadow target, and matches the
 * currently active verified isolated test server's primary database.
 */
export function assertIsolatedTestDatabaseTarget(
  targetUrl: string | undefined,
  activeTarget: IsolatedTestServerTarget | null | undefined
): ParsedDatabaseEndpoint {
  const endpoint = parseAndValidateDatabaseEndpoint(targetUrl, "DATABASE_URL");
  const verifiedActive = assertVerifiedActiveTargetObject(
    activeTarget,
    endpoint.redactedTarget
  );

  const activeEndpoint = parseAndValidateDatabaseEndpoint(
    verifiedActive.connectionString,
    "activeTarget.connectionString"
  );

  if (
    verifiedActive.shadowPort !== undefined &&
    endpoint.canonicalHostname ===
      (verifiedActive.shadowCanonicalHostname ?? "127.0.0.1") &&
    endpoint.port === verifiedActive.shadowPort &&
    endpoint.databaseName === verifiedActive.shadowDatabaseName &&
    (endpoint.port !== activeEndpoint.port ||
      endpoint.databaseName !== activeEndpoint.databaseName)
  ) {
    throw new TestDatabaseIsolationError(
      "PRIMARY_SHADOW_INTERCHANGED",
      `Refusing primary database operation on shadow target ${endpoint.redactedTarget}.`
    );
  }

  if (
    endpoint.hostname !== activeEndpoint.hostname ||
    endpoint.port !== activeEndpoint.port ||
    endpoint.databaseName !== activeEndpoint.databaseName ||
    endpoint.hostname !== verifiedActive.hostname ||
    endpoint.port !== verifiedActive.port ||
    endpoint.databaseName !== verifiedActive.databaseName
  ) {
    throw new TestDatabaseIsolationError(
      "TARGET_MISMATCH",
      `Refusing database operation: target ${endpoint.redactedTarget} does not match active isolated server "${verifiedActive.serverName}" (${activeEndpoint.redactedTarget}).`
    );
  }

  return endpoint;
}

/**
 * Independently validates `shadowUrl` against the registered shadow database of
 * `activeTarget` and prevents primary/shadow target interchange.
 */
export function assertIsolatedShadowDatabaseTarget(
  shadowUrl: string | undefined,
  activeTarget: IsolatedTestServerTarget | null | undefined
): ParsedDatabaseEndpoint {
  const shadowEndpoint = parseAndValidateDatabaseEndpoint(
    shadowUrl,
    "SHADOW_DATABASE_URL"
  );
  const verifiedActive = assertVerifiedActiveTargetObject(
    activeTarget,
    shadowEndpoint.redactedTarget
  );

  const activePrimary = parseAndValidateDatabaseEndpoint(
    verifiedActive.connectionString,
    "activeTarget.connectionString"
  );

  if (
    shadowEndpoint.canonicalHostname === activePrimary.canonicalHostname &&
    shadowEndpoint.port === activePrimary.port &&
    shadowEndpoint.databaseName === activePrimary.databaseName
  ) {
    throw new TestDatabaseIsolationError(
      "PRIMARY_SHADOW_INTERCHANGED",
      `Refusing shadow database operation on primary target ${shadowEndpoint.redactedTarget}.`
    );
  }

  if (
    !verifiedActive.shadowConnectionString ||
    verifiedActive.shadowPort === undefined ||
    !verifiedActive.shadowDatabaseName ||
    !verifiedActive.shadowHostname
  ) {
    throw new TestDatabaseIsolationError(
      "MISSING_SHADOW_TARGET",
      `Active isolated server "${verifiedActive.serverName}" has no registered shadow database target.`
    );
  }

  const activeShadow = parseAndValidateDatabaseEndpoint(
    verifiedActive.shadowConnectionString,
    "activeTarget.shadowConnectionString"
  );

  if (
    shadowEndpoint.hostname !== activeShadow.hostname ||
    shadowEndpoint.port !== activeShadow.port ||
    shadowEndpoint.databaseName !== activeShadow.databaseName ||
    shadowEndpoint.hostname !== verifiedActive.shadowHostname ||
    shadowEndpoint.port !== verifiedActive.shadowPort ||
    shadowEndpoint.databaseName !== verifiedActive.shadowDatabaseName
  ) {
    throw new TestDatabaseIsolationError(
      "SHADOW_TARGET_MISMATCH",
      `Refusing migration: shadow target ${shadowEndpoint.redactedTarget} does not match active shadow database (${activeShadow.redactedTarget}).`
    );
  }

  return shadowEndpoint;
}

function validateLiveIdentityRowAgainstEndpoint(
  rows: ReadonlyArray<LiveDatabaseIdentityRow>,
  expected: ParsedDatabaseEndpoint,
  isPrismaDevEmbedded: boolean
): VerifiedLiveDatabaseIdentity {
  if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]) {
    throw new TestDatabaseIsolationError(
      "EMPTY_LIVE_IDENTITY",
      `Live database identity check (${LIVE_IDENTITY_SQL}) returned ${Array.isArray(rows) ? rows.length : "non-array"} rows.`
    );
  }

  const row = rows[0];
  if (typeof row.db !== "string" || row.db.trim().length === 0) {
    throw new TestDatabaseIsolationError(
      "INVALID_LIVE_IDENTITY",
      "Live database identity check returned an empty or non-string database name."
    );
  }

  const liveDb = row.db.trim();
  const lowerLiveDb = liveDb.toLowerCase();

  if (lowerLiveDb === "magnificate") {
    throw new TestDatabaseIsolationError(
      "LIVE_DB_IS_MAGNIFICATE",
      `CRITICAL ABORT: Live connection reported current_database() = "${liveDb}". Refusing destructive operation.`
    );
  }

  if (FORBIDDEN_DATABASE_NAMES.has(lowerLiveDb)) {
    throw new TestDatabaseIsolationError(
      "LIVE_DB_FORBIDDEN",
      `CRITICAL ABORT: Live connection reported protected database "${liveDb}".`
    );
  }

  if (liveDb !== expected.databaseName) {
    throw new TestDatabaseIsolationError(
      "LIVE_DB_MISMATCH",
      `Live database "${liveDb}" does not match expected isolated database "${expected.databaseName}".`
    );
  }

  const rawPort = row.port;
  if (rawPort === null || rawPort === undefined) {
    if (!isPrismaDevEmbedded) {
      throw new TestDatabaseIsolationError(
        "LIVE_PORT_MISSING",
        `Live connection reported null inet_server_port() for non-embedded target ${expected.redactedTarget}.`
      );
    }
    return Object.freeze({ db: liveDb, port: null });
  }

  const livePort =
    typeof rawPort === "number"
      ? rawPort
      : typeof rawPort === "string" && /^\d+$/.test(rawPort.trim())
        ? Number(rawPort.trim())
        : Number.NaN;

  if (!Number.isInteger(livePort) || livePort < 1 || livePort > 65535) {
    throw new TestDatabaseIsolationError(
      "INVALID_LIVE_IDENTITY",
      `Live connection reported invalid inet_server_port(): "${String(rawPort)}".`
    );
  }

  if (livePort === 5432) {
    throw new TestDatabaseIsolationError(
      "LIVE_PORT_IS_5432",
      "CRITICAL ABORT: Live connection reported inet_server_port() = 5432. Refusing destructive operation."
    );
  }

  if (FORBIDDEN_TEST_PORTS.has(livePort)) {
    throw new TestDatabaseIsolationError(
      "LIVE_PORT_FORBIDDEN",
      `CRITICAL ABORT: Live connection reported reserved port ${livePort}. Refusing destructive operation.`
    );
  }

  if (livePort !== expected.port) {
    throw new TestDatabaseIsolationError(
      "LIVE_PORT_MISMATCH",
      `Live connection port ${livePort} does not match expected isolated server port ${expected.port}.`
    );
  }

  return Object.freeze({ db: liveDb, port: livePort });
}

/**
 * Verifies live primary database identity via `SELECT current_database() AS db,
 * inet_server_port() AS port` before any destructive SQL operation.
 */
export async function verifyLiveTestDatabaseIdentity(options: {
  targetUrl: string | undefined;
  activeTarget: IsolatedTestServerTarget | null | undefined;
  queryIdentity: () => Promise<ReadonlyArray<LiveDatabaseIdentityRow>>;
}): Promise<VerifiedLiveDatabaseIdentity> {
  const expected = assertIsolatedTestDatabaseTarget(
    options.targetUrl,
    options.activeTarget
  );
  const rows = await options.queryIdentity();
  return validateLiveIdentityRowAgainstEndpoint(
    rows,
    expected,
    options.activeTarget!.isPrismaDevEmbedded
  );
}

/**
 * Verifies live shadow database identity via `SELECT current_database() AS db,
 * inet_server_port() AS port` before `prisma migrate deploy`.
 */
export async function verifyLiveShadowDatabaseIdentity(options: {
  shadowUrl: string | undefined;
  activeTarget: IsolatedTestServerTarget | null | undefined;
  queryIdentity: () => Promise<ReadonlyArray<LiveDatabaseIdentityRow>>;
}): Promise<VerifiedLiveDatabaseIdentity> {
  const expectedShadow = assertIsolatedShadowDatabaseTarget(
    options.shadowUrl,
    options.activeTarget
  );
  const rows = await options.queryIdentity();
  return validateLiveIdentityRowAgainstEndpoint(
    rows,
    expectedShadow,
    options.activeTarget!.isPrismaDevEmbedded
  );
}

async function queryIdentityWithDedicatedClient(
  connectionString: string
): Promise<ReadonlyArray<LiveDatabaseIdentityRow>> {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 5_000,
    query_timeout: 5_000,
  });
  client.on("error", () => {
    // Handled via awaited connect/query/end promises
  });
  await client.connect();
  try {
    const res = await client.query<LiveDatabaseIdentityRow>(LIVE_IDENTITY_SQL);
    return res.rows;
  } finally {
    await client.end().catch(() => undefined);
  }
}

/**
 * Acquires ONE `PoolClient` from `pool`, verifies live database identity on
 * that exact client, executes `work(client)` on that same client, and always
 * releases the client in `finally`.
 */
export async function withVerifiedIsolatedPgClient<T>(
  options: {
    pool: Pool;
    targetUrl: string | undefined;
    activeTarget: IsolatedTestServerTarget | null | undefined;
  },
  work: (client: PoolClient) => Promise<T>
): Promise<T> {
  assertIsolatedTestDatabaseTarget(options.targetUrl, options.activeTarget);
  const client = await options.pool.connect();
  let releaseWithError: Error | undefined;
  try {
    await verifyLiveTestDatabaseIdentity({
      targetUrl: options.targetUrl,
      activeTarget: options.activeTarget,
      queryIdentity: async () =>
        (await client.query<LiveDatabaseIdentityRow>(LIVE_IDENTITY_SQL)).rows,
    });
    return await work(client);
  } catch (err) {
    releaseWithError = err instanceof Error ? err : new Error(String(err));
    throw err;
  } finally {
    client.release(releaseWithError);
  }
}

export function stripAmbientPgEnvVars(env: NodeJS.ProcessEnv): void {
  for (const key of AMBIENT_PG_ENV_VARS) {
    delete env[key];
  }
}

/**
 * Constructs a minimal allowlisted child-process environment containing ONLY
 * essential OS runtime paths plus explicit isolated variables. Never inherits
 * ambient `DATABASE_URL`, `SHADOW_DATABASE_URL`, `PG*`, `NODE_OPTIONS`, or
 * `.env` secrets, and sets `DOTENV_CONFIG_PATH` to a nonexistent sentinel so
 * `import "dotenv/config"` in child processes never reads `.env` from disk.
 */
export function buildMinimalIsolatedChildEnv(
  baseEnv: Record<string, string | undefined>,
  explicitVars: Record<string, string | undefined>
): NodeJS.ProcessEnv {
  const minimalEnv = {} as NodeJS.ProcessEnv;

  for (const [key, value] of Object.entries(baseEnv)) {
    if (value !== undefined && SAFE_OS_CHILD_ENV_KEYS.has(key.toLowerCase())) {
      minimalEnv[key] = value;
    }
  }

  minimalEnv.DOTENV_CONFIG_PATH = NONEXISTENT_DOTENV_SENTINEL_PATH;
  minimalEnv.DOTENV_CONFIG_OVERRIDE = "false";
  minimalEnv.DOTENV_CONFIG_QUIET = "true";

  for (const [key, value] of Object.entries(explicitVars)) {
    if (value === undefined) {
      delete minimalEnv[key];
    } else {
      minimalEnv[key] = value;
    }
  }

  stripAmbientPgEnvVars(minimalEnv);
  return minimalEnv;
}

export function buildIsolatedChildDatabaseEnv(
  baseEnv: Record<string, string | undefined>,
  overrides: Record<string, string | undefined>
): NodeJS.ProcessEnv {
  const nextEnv = { ...baseEnv } as NodeJS.ProcessEnv;
  stripAmbientPgEnvVars(nextEnv);
  delete nextEnv.DATABASE_URL;
  delete nextEnv.SHADOW_DATABASE_URL;
  nextEnv.DOTENV_CONFIG_PATH = NONEXISTENT_DOTENV_SENTINEL_PATH;
  nextEnv.DOTENV_CONFIG_OVERRIDE = "false";
  nextEnv.DOTENV_CONFIG_QUIET = "true";
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete nextEnv[key];
    } else {
      nextEnv[key] = value;
    }
  }
  return nextEnv;
}

/**
 * Unconditionally replaces any inherited `DATABASE_URL` / `SHADOW_DATABASE_URL`,
 * strips `PG*` variables, and blocks `dotenv/config` from loading `.env`.
 */
export function sanitizeAmbientTestEnvironment(env: NodeJS.ProcessEnv): void {
  stripAmbientPgEnvVars(env);
  env.DATABASE_URL = UNIT_SENTINEL_DATABASE_URL;
  env.SHADOW_DATABASE_URL = UNIT_SENTINEL_SHADOW_DATABASE_URL;
  env.DOTENV_CONFIG_PATH = NONEXISTENT_DOTENV_SENTINEL_PATH;
  env.DOTENV_CONFIG_OVERRIDE = "false";
  env.DOTENV_CONFIG_QUIET = "true";
}

/**
 * Runs `prisma migrate deploy` ONLY after:
 * 1. Confirming the owning isolated server is active (`isServerActive`).
 * 2. Independently validating static primary and shadow endpoints against `activeTarget`.
 * 3. Verifying live database identity (`SELECT current_database() AS db, inet_server_port() AS port`)
 *    on BOTH the primary database and the shadow database prior to migration execution.
 * 4. Re-checking `isServerActive` immediately before spawning Prisma CLI.
 * 5. Passing a minimal allowlisted child environment (`buildMinimalIsolatedChildEnv`).
 *
 * Connection Boundary Note:
 * `prisma migrate deploy` executes in a separate Prisma CLI subprocess whose
 * schema engine establishes its own TCP connections to `DATABASE_URL` and
 * `SHADOW_DATABASE_URL`; parent preflight queries and Prisma CLI do not share
 * an in-memory socket. Target substitution between preflight and CLI execution
 * is prevented because the owning test process holds the active `@prisma/dev`
 * TCP listeners bound on `127.0.0.1:<port>` throughout migration execution.
 */
export async function runIsolatedPrismaMigrateDeploy(options: {
  databaseUrl: string;
  shadowDatabaseUrl: string;
  activeTarget: IsolatedTestServerTarget | null | undefined;
  baseEnv?: Record<string, string | undefined>;
  isServerActive?: () => boolean;
  queryPrimaryIdentity?: () => Promise<ReadonlyArray<LiveDatabaseIdentityRow>>;
  queryShadowIdentity?: () => Promise<ReadonlyArray<LiveDatabaseIdentityRow>>;
  spawnMigration?: (params: {
    prismaCliPath: string;
    env: NodeJS.ProcessEnv;
  }) => Promise<{ exitCode: number; stderr: string }>;
  stdio?: "pipe" | "inherit";
}): Promise<void> {
  if (options.isServerActive && !options.isServerActive()) {
    throw new TestDatabaseIsolationError(
      "SERVER_NOT_ACTIVE",
      "Refusing migration: isolated test database server is not active."
    );
  }

  assertIsolatedTestDatabaseTarget(options.databaseUrl, options.activeTarget);
  assertIsolatedShadowDatabaseTarget(
    options.shadowDatabaseUrl,
    options.activeTarget
  );

  const primaryUrl = options.databaseUrl.trim();
  const shadowUrl = options.shadowDatabaseUrl.trim();

  await verifyLiveTestDatabaseIdentity({
    targetUrl: primaryUrl,
    activeTarget: options.activeTarget,
    queryIdentity:
      options.queryPrimaryIdentity ??
      (() => queryIdentityWithDedicatedClient(primaryUrl)),
  });

  await verifyLiveShadowDatabaseIdentity({
    shadowUrl,
    activeTarget: options.activeTarget,
    queryIdentity:
      options.queryShadowIdentity ??
      (() => queryIdentityWithDedicatedClient(shadowUrl)),
  });

  if (options.isServerActive && !options.isServerActive()) {
    throw new TestDatabaseIsolationError(
      "SERVER_NOT_ACTIVE",
      "Refusing migration: isolated test database server stopped during preflight verification."
    );
  }

  const migrationEnv = buildMinimalIsolatedChildEnv(
    options.baseEnv ?? process.env,
    {
      NODE_ENV: "test",
      DATABASE_URL: primaryUrl,
      SHADOW_DATABASE_URL: shadowUrl,
      PRISMA_HIDE_UPDATE_MESSAGE: "1",
    }
  );

  const prismaCliPath = path.resolve(
    process.cwd(),
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );

  const runSpawn =
    options.spawnMigration ??
    (({ prismaCliPath: cli, env }) =>
      new Promise<{ exitCode: number; stderr: string }>((resolve, reject) => {
        const stdioMode = options.stdio ?? "pipe";
        const child = spawn(process.execPath, [cli, "migrate", "deploy"], {
          stdio: stdioMode === "inherit" ? "inherit" : ["ignore", "pipe", "pipe"],
          shell: false,
          env,
        });
        let stderr = "";
        child.stderr?.on("data", (chunk) => {
          stderr += String(chunk);
        });
        child.on("error", reject);
        child.on("exit", (code) => {
          resolve({ exitCode: code ?? 1, stderr });
        });
      }));

  const { exitCode, stderr } = await runSpawn({
    prismaCliPath,
    env: migrationEnv,
  });

  if (exitCode !== 0) {
    const suffix = stderr.trim() ? `: ${stderr.trim()}` : "";
    throw new Error(`prisma migrate deploy failed (${exitCode})${suffix}`);
  }
}

function normalizePathForComparison(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

export function assertIsolatedTempUploadDir(
  uploadDir: string,
  options?: { workspaceRoot?: string; tempRoot?: string }
): string {
  if (typeof uploadDir !== "string" || uploadDir.trim().length === 0) {
    throw new TestDatabaseIsolationError(
      "UNSAFE_E2E_UPLOAD_DIR",
      "E2E upload directory must be a non-empty path under os.tmpdir()."
    );
  }

  const resolvedUpload = path.resolve(uploadDir);
  const resolvedTempRoot = path.resolve(options?.tempRoot ?? os.tmpdir());
  const resolvedWorkspace = path.resolve(options?.workspaceRoot ?? process.cwd());

  const normUpload = normalizePathForComparison(resolvedUpload);
  const normTempPrefix = normalizePathForComparison(resolvedTempRoot) + path.sep;
  const normWorkspace = normalizePathForComparison(resolvedWorkspace);
  const normWorkspacePrefix = normWorkspace + path.sep;

  if (!normUpload.startsWith(normTempPrefix)) {
    throw new TestDatabaseIsolationError(
      "UNSAFE_E2E_UPLOAD_DIR",
      "E2E upload directory must reside strictly inside os.tmpdir()."
    );
  }

  if (normUpload === normWorkspace || normUpload.startsWith(normWorkspacePrefix)) {
    throw new TestDatabaseIsolationError(
      "UNSAFE_E2E_UPLOAD_DIR",
      "E2E upload directory must not point inside the project workspace."
    );
  }

  return resolvedUpload;
}

export function buildIsolatedE2EServerEnv(options: {
  baseEnv: Record<string, string | undefined>;
  activeTarget: IsolatedTestServerTarget;
  shadowDatabaseUrl: string;
  baseUrl: string;
  uploadDir: string;
  distDir?: string;
  logLevel?: "debug" | "info" | "warn" | "error";
}): NodeJS.ProcessEnv {
  assertIsolatedTestDatabaseTarget(
    options.activeTarget.connectionString,
    options.activeTarget
  );
  assertIsolatedShadowDatabaseTarget(
    options.shadowDatabaseUrl,
    options.activeTarget
  );
  const validatedUploadDir = assertIsolatedTempUploadDir(options.uploadDir);

  return buildIsolatedChildDatabaseEnv(options.baseEnv, {
    NODE_ENV: "development",
    DATABASE_URL: options.activeTarget.connectionString,
    SHADOW_DATABASE_URL: options.shadowDatabaseUrl.trim(),
    DB_POOL_MAX: "1",
    APP_URL: options.baseUrl,
    SESSION_SECRET: "e2e-session-secret-0123456789abcdef0123456789abcdef",
    INVITATION_HMAC_SECRET:
      "e2e-invitation-hmac-secret-0123456789abcdef0123456",
    ENABLE_TEST_ENDPOINTS: "true",
    LOCAL_UPLOAD_DIR: validatedUploadDir,
    LOG_LEVEL: options.logLevel ?? "warn",
    NEXT_DIST_DIR: options.distDir ?? ".next-e2e",
  });
}

export interface OwnedClosableServer {
  close: () => Promise<void>;
}

export interface OwnedProcessLike {
  readonly pid?: number;
  readonly exitCode: number | null;
  readonly signalCode: NodeJS.Signals | null;
  readonly killed?: boolean;
  kill: (signal?: NodeJS.Signals | number) => boolean;
  once: (event: "exit", listener: () => void) => unknown;
}

function defaultTerminateOwnedProcessTree(proc: OwnedProcessLike): Promise<void> {
  const pid = proc.pid;
  if (
    typeof pid !== "number" ||
    !Number.isInteger(pid) ||
    pid <= 0 ||
    pid === process.pid ||
    pid === process.ppid
  ) {
    return Promise.resolve();
  }
  if (proc.exitCode !== null || proc.signalCode !== null) {
    return Promise.resolve();
  }

  if (process.platform === "win32") {
    return new Promise((resolve) => {
      const killer = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        shell: false,
      });
      killer.on("exit", () => resolve());
      killer.on("error", () => resolve());
    });
  }

  try {
    proc.kill("SIGTERM");
  } catch {
    // Process already exited
  }
  return Promise.resolve();
}

export interface E2ERunResourceTracker {
  createOwnedTempUploadDir: (prefix?: string) => string;
  registerOwnedDbServer: <T extends OwnedClosableServer>(server: T) => T;
  prepareOwnedNextDistDir: (distDirPath: string) => {
    resolvedDistDir: string;
    ownedByCurrentRun: boolean;
  };
  registerOwnedNextProcess: <T extends OwnedProcessLike>(child: T) => T;
  hasActiveDbServer: () => boolean;
  getCleanupErrors: () => ReadonlyArray<Error>;
  cleanup: () => Promise<void>;
}

/**
 * Tracks strictly the resources created by a single E2E run (temp upload dir,
 * `@prisma/dev` server, spawned `next dev` process, and `.next-e2e` ONLY when
 * newly created by this run's Next server) and cleans them up idempotently
 * without masking the caller's original failure or terminating unrelated PIDs.
 */
export function createE2ERunResourceTracker(options?: {
  tempRoot?: string;
  workspaceRoot?: string;
  dbCloseTimeoutMs?: number;
  terminateProcess?: (proc: OwnedProcessLike) => Promise<void>;
  rmPath?: (targetPath: string) => Promise<void>;
}): E2ERunResourceTracker {
  let ownedUploadDir: string | null = null;
  let ownedDbServer: OwnedClosableServer | null = null;
  let dbServerActive = false;
  let ownedNextDistDir: string | null = null;
  let ownedNextProcess: OwnedProcessLike | null = null;
  let nextProcessExited = false;
  let cleanupPromise: Promise<void> | null = null;
  const cleanupErrors: Error[] = [];

  const tempRoot = options?.tempRoot ?? os.tmpdir();
  const workspaceRoot = options?.workspaceRoot ?? process.cwd();
  const dbCloseTimeoutMs = options?.dbCloseTimeoutMs ?? 2_000;
  const terminateProcess =
    options?.terminateProcess ?? defaultTerminateOwnedProcessTree;
  const rmPath =
    options?.rmPath ??
    ((targetPath: string) =>
      fs.promises.rm(targetPath, { recursive: true, force: true }));

  const recordCleanupError = (err: unknown) => {
    cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
  };

  return {
    createOwnedTempUploadDir(
      prefix = `magnificate-e2e-uploads-${process.pid}-`
    ): string {
      const rawCreated = fs.mkdtempSync(path.join(tempRoot, prefix));
      const validated = assertIsolatedTempUploadDir(rawCreated, {
        tempRoot,
        workspaceRoot,
      });
      ownedUploadDir = validated;
      return validated;
    },

    registerOwnedDbServer<T extends OwnedClosableServer>(server: T): T {
      ownedDbServer = server;
      dbServerActive = true;
      return server;
    },

    prepareOwnedNextDistDir(distDirPath: string) {
      const resolvedDistDir = path.resolve(distDirPath);
      const alreadyExisted = fs.existsSync(resolvedDistDir);
      if (!alreadyExisted) {
        ownedNextDistDir = resolvedDistDir;
      } else {
        ownedNextDistDir = null;
      }
      return {
        resolvedDistDir,
        ownedByCurrentRun: !alreadyExisted,
      };
    },

    registerOwnedNextProcess<T extends OwnedProcessLike>(child: T): T {
      const pid = child.pid;
      if (
        typeof pid === "number" &&
        Number.isInteger(pid) &&
        pid > 0 &&
        pid !== process.pid &&
        pid !== process.ppid
      ) {
        ownedNextProcess = child;
        nextProcessExited =
          child.exitCode !== null || child.signalCode !== null;
        if (!nextProcessExited) {
          child.once("exit", () => {
            nextProcessExited = true;
          });
        }
      }
      return child;
    },

    hasActiveDbServer(): boolean {
      return dbServerActive && ownedDbServer !== null;
    },

    getCleanupErrors(): ReadonlyArray<Error> {
      return cleanupErrors;
    },

    cleanup(): Promise<void> {
      if (cleanupPromise) {
        return cleanupPromise;
      }

      cleanupPromise = (async () => {
        if (
          ownedNextProcess &&
          !nextProcessExited &&
          ownedNextProcess.exitCode === null &&
          ownedNextProcess.signalCode === null &&
          typeof ownedNextProcess.pid === "number" &&
          ownedNextProcess.pid > 0 &&
          ownedNextProcess.pid !== process.pid &&
          ownedNextProcess.pid !== process.ppid
        ) {
          try {
            await terminateProcess(ownedNextProcess);
          } catch (err) {
            recordCleanupError(err);
          }
        }

        if (ownedDbServer) {
          dbServerActive = false;
          const serverToClose = ownedDbServer;
          ownedDbServer = null;
          try {
            await Promise.race([
              serverToClose.close(),
              new Promise<void>((resolve) =>
                setTimeout(resolve, dbCloseTimeoutMs)
              ),
            ]);
          } catch (err) {
            recordCleanupError(err);
          }
        }

        if (ownedUploadDir) {
          const uploadDirToRemove = ownedUploadDir;
          ownedUploadDir = null;
          try {
            const safeUploadPath = assertIsolatedTempUploadDir(
              uploadDirToRemove,
              { tempRoot, workspaceRoot }
            );
            await rmPath(safeUploadPath);
          } catch (err) {
            recordCleanupError(err);
          }
        }

        // Delete `.next-e2e` ONLY if it did not pre-exist AND this run actually spawned Next
        if (ownedNextDistDir && ownedNextProcess !== null) {
          const distToRemove = ownedNextDistDir;
          ownedNextDistDir = null;
          try {
            await rmPath(distToRemove);
          } catch (err) {
            recordCleanupError(err);
          }
        }
      })();

      return cleanupPromise;
    },
  };
}

/**
 * Executes a raw SQL migration/fixture string in a child Node process ONLY after
 * verifying `assertIsolatedTestDatabaseTarget` in the parent, passing a minimal
 * allowlisted child environment, acquiring ONE checked-out `PoolClient` in the
 * child, verifying live `SELECT current_database() AS db, inet_server_port() AS port`
 * on that exact client, and executing `sql` on that same client.
 */
export function spawnIsolatedSqlFile(options: {
  dbUrl: string;
  sql: string;
  activeTarget: IsolatedTestServerTarget | null | undefined;
  tmpDir?: string;
}): Promise<void> {
  const endpoint = assertIsolatedTestDatabaseTarget(
    options.dbUrl,
    options.activeTarget
  );
  const activeTarget = options.activeTarget!;

  return new Promise((resolve, reject) => {
    const script = `
      const { Pool } = require("pg");
      const fs = require("node:fs");
      (async () => {
        const pool = new Pool({
          connectionString: process.env.TARGET_DB_URL,
          max: 1,
          connectionTimeoutMillis: 5000,
          query_timeout: 30000,
        });
        const client = await pool.connect();
        let releaseErr;
        try {
          const idRes = await client.query(${JSON.stringify(LIVE_IDENTITY_SQL)});
          if (!idRes.rows || idRes.rows.length !== 1 || !idRes.rows[0]) {
            throw new Error("[TestDatabaseIsolationGuard:EMPTY_LIVE_IDENTITY] Empty live identity response.");
          }
          const liveDb = String(idRes.rows[0].db || "").trim();
          const rawPort = idRes.rows[0].port;
          if (!liveDb || liveDb.toLowerCase() === "magnificate") {
            throw new Error("[TestDatabaseIsolationGuard:LIVE_DB_IS_MAGNIFICATE] Refusing child SQL against magnificate.");
          }
          if (liveDb !== process.env.EXPECTED_DB_NAME) {
            throw new Error("[TestDatabaseIsolationGuard:LIVE_DB_MISMATCH] Child live DB mismatch.");
          }
          if (rawPort === null || rawPort === undefined) {
            if (process.env.EXPECTED_EMBEDDED !== "1") {
              throw new Error("[TestDatabaseIsolationGuard:LIVE_PORT_MISSING] Unexpected null inet_server_port().");
            }
          } else {
            const livePort = Number(rawPort);
            if (!Number.isInteger(livePort) || livePort === 5432 || livePort === 51214 || livePort === 51215) {
              throw new Error("[TestDatabaseIsolationGuard:LIVE_PORT_FORBIDDEN] Refusing child SQL on forbidden port " + String(rawPort));
            }
            if (livePort !== Number(process.env.EXPECTED_DB_PORT)) {
              throw new Error("[TestDatabaseIsolationGuard:LIVE_PORT_MISMATCH] Child live port mismatch.");
            }
          }
          const sql = fs.readFileSync(process.env.TARGET_SQL_FILE, "utf8");
          await client.query(sql);
        } catch (err) {
          releaseErr = err instanceof Error ? err : new Error(String(err));
          throw err;
        } finally {
          client.release(releaseErr);
          await pool.end().catch(() => undefined);
        }
      })().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
    `;

    const baseTmpDir =
      options.tmpDir ?? path.resolve(process.cwd(), ".prisma-dev");
    fs.mkdirSync(baseTmpDir, { recursive: true });
    const tmpFile = path.join(
      baseTmpDir,
      `mig-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.sql`
    );
    fs.writeFileSync(tmpFile, options.sql, "utf8");

    const childEnv = buildMinimalIsolatedChildEnv(process.env, {
      NODE_ENV: "test",
      TARGET_DB_URL: options.dbUrl.trim(),
      TARGET_SQL_FILE: tmpFile,
      EXPECTED_DB_NAME: endpoint.databaseName,
      EXPECTED_DB_PORT: String(endpoint.port),
      EXPECTED_EMBEDDED: activeTarget.isPrismaDevEmbedded ? "1" : "0",
    });

    const child = spawn(process.execPath, ["-e", script], {
      stdio: ["ignore", "inherit", "pipe"],
      shell: false,
      env: childEnv,
    });

    let stderr = "";
    child.stderr?.on("data", (chunk) => {
      const text = String(chunk);
      stderr += text;
      process.stderr.write(text);
    });

    child.on("error", (err) => {
      fs.rmSync(tmpFile, { force: true });
      reject(err);
    });

    child.on("exit", (code) => {
      fs.rmSync(tmpFile, { force: true });
      if (code === 0) {
        resolve();
      } else {
        const guardTagMatch = /\[TestDatabaseIsolationGuard:[A-Z0-9_]+\]/.exec(
          stderr
        );
        const reasonSuffix = guardTagMatch ? ` (${guardTagMatch[0]})` : "";
        reject(
          new Error(
            `Isolated SQL runner exited with code ${code}${reasonSuffix}`
          )
        );
      }
    });
  });
}
