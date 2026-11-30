import { z } from "zod";
import { logger } from "@/lib/logging/logger";

export const RUNTIME_STORAGE_ADAPTER_IDS = ["local", "oci"] as const;
export type RuntimeStorageAdapterId =
  (typeof RUNTIME_STORAGE_ADAPTER_IDS)[number];

/**
 * Provisional production connection-pool ceiling retained from Phase 1/3 baseline.
 * Final sizing is deferred until Phase 13 verification on the target Oracle ARM64 VM
 * (`SHOW max_connections`, worker process count, backup/cron concurrency, load telemetry).
 */
export const PROVISIONAL_PRODUCTION_DB_POOL_MAX = 15;
export const DEFAULT_NON_PROD_DB_POOL_MAX = 5;

const PLACEHOLDER_SECRET_RE =
  /replace[-_]?with|changeme|example[-_]?secret|your[-_]?secret/i;

const AUTHORITATIVE_ISO_OFFSET_RE =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?(?:Z|[+-]([01]\d|2[0-3]):([0-5]\d))$/i;

export function isValidPostgresConnectionUri(value: string): boolean {
  if (!value || value !== value.trim() || /\s/.test(value)) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return false;
  }

  const socketHost = parsed.searchParams.get("host")?.trim();
  if (!parsed.hostname && !socketHost) {
    return false;
  }

  let dbName: string;
  try {
    dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  } catch {
    return false;
  }

  return dbName.length > 0 && !dbName.includes("/");
}

export function isValidIsoTimestampWithOffset(value: string): boolean {
  if (!value || value !== value.trim()) {
    return false;
  }

  const match = AUTHORITATIVE_ISO_OFFSET_RE.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() + 1 !== month ||
    utcDate.getUTCDate() !== day
  ) {
    return false;
  }

  return Number.isFinite(Date.parse(value));
}

function isPlaceholderSecret(secret: string): boolean {
  return PLACEHOLDER_SECRET_RE.test(secret);
}

function isLoopbackOrLocalhostHostname(hostname: string): boolean {
  const normalized = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  return (
    normalized === "localhost" ||
    normalized.endsWith(".localhost") ||
    normalized === "127.0.0.1" ||
    normalized.startsWith("127.") ||
    normalized === "0.0.0.0" ||
    normalized === "::1"
  );
}

function emptyToUndefined(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function strictBoundedIntBase(options: { min: number; max: number }) {
  return z
    .string()
    .regex(/^\d+$/, "Must be a positive integer")
    .transform((v) => Number(v))
    .pipe(
      z
        .number()
        .int()
        .min(options.min, `Must be at least ${options.min}`)
        .max(options.max, `Must be at most ${options.max}`)
    );
}

function strictBoundedIntWithDefault(options: {
  min: number;
  max: number;
  defaultValue: number;
}) {
  return strictBoundedIntBase(options).default(options.defaultValue);
}

function strictOptionalBoundedInt(options: { min: number; max: number }) {
  return strictBoundedIntBase(options).optional();
}

function sanitizeValidationMessage(message: string): string {
  return message
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s"';]+/gi, "[REDACTED_URI]")
    .replace(/\bre_[A-Za-z0-9_]+\b/g, "[REDACTED]");
}

/**
 * Runtime environment schema.
 * Note: `MAGNIFICATE_FINAL_DAY_AT` is intentionally omitted in Phase 3 and deferred
 * to Phase 7 event scheduling to prevent competing schedule sources.
 */
const rawEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z
    .string({ error: "DATABASE_URL is required" })
    .min(1, "DATABASE_URL is required")
    .refine(
      isValidPostgresConnectionUri,
      "DATABASE_URL must be a valid PostgreSQL connection URI (postgres:// or postgresql:// with host and database name)"
    ),
  SHADOW_DATABASE_URL: z
    .string()
    .refine(
      isValidPostgresConnectionUri,
      "SHADOW_DATABASE_URL must be a valid PostgreSQL connection URI (postgres:// or postgresql:// with host and database name)"
    )
    .optional(),
  DB_POOL_MAX: strictOptionalBoundedInt({ min: 1, max: 50 }),
  DB_POOL_CONNECT_TIMEOUT_MS: strictBoundedIntWithDefault({
    min: 500,
    max: 30_000,
    defaultValue: 5_000,
  }),
  DB_POOL_IDLE_TIMEOUT_MS: strictBoundedIntWithDefault({
    min: 1_000,
    max: 300_000,
    defaultValue: 30_000,
  }),
  DB_POOL_STATEMENT_TIMEOUT_MS: strictBoundedIntWithDefault({
    min: 1_000,
    max: 120_000,
    defaultValue: 15_000,
  }),
  DB_POOL_QUERY_TIMEOUT_MS: strictBoundedIntWithDefault({
    min: 1_000,
    max: 120_000,
    defaultValue: 20_000,
  }),
  DB_HEALTH_TIMEOUT_MS: strictBoundedIntWithDefault({
    min: 250,
    max: 10_000,
    defaultValue: 2_000,
  }),
  APP_URL: z
    .string()
    .url("APP_URL must be a valid URL")
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "APP_URL must use http:// or https://")
    .default("http://localhost:3000"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SESSION_SECRET: z
    .string({ error: "SESSION_SECRET is required" })
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  INVITATION_HMAC_SECRET: z
    .string({ error: "INVITATION_HMAC_SECRET is required" })
    .min(32, "INVITATION_HMAC_SECRET must be at least 32 characters"),
  SESSION_TTL_HOURS: strictBoundedIntWithDefault({
    min: 1,
    max: 720,
    defaultValue: 168,
  }),
  AUTH_RATE_LIMIT_MAX_ATTEMPTS: strictBoundedIntWithDefault({
    min: 1,
    max: 200,
    defaultValue: 10,
  }),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: strictBoundedIntWithDefault({
    min: 10,
    max: 86_400,
    defaultValue: 900,
  }),
  MEDIA_STORAGE_PROVIDER: z
    .enum(RUNTIME_STORAGE_ADAPTER_IDS)
    .default("local"),
  LOCAL_UPLOAD_DIR: z.string().min(1).default("storage/uploads"),
  MEDIA_MAX_FILE_BYTES: strictBoundedIntWithDefault({
    min: 1_024,
    max: 25 * 1024 * 1024,
    defaultValue: 5 * 1024 * 1024,
  }),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  ENABLE_TEST_ENDPOINTS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  EMAIL_DAILY_QUOTA: strictBoundedIntWithDefault({
    min: 1,
    max: 10_000,
    defaultValue: 80,
  }),
  MAGNIFICATE_OPENING_AT: z
    .string()
    .refine(
      isValidIsoTimestampWithOffset,
      "MAGNIFICATE_OPENING_AT must be a valid ISO-8601 timestamp with explicit timezone offset (e.g. 2026-12-01T09:00:00+05:30)"
    )
    .optional(),
});

type RawParsedEnv = z.infer<typeof rawEnvSchema>;

export type AppEnv = Omit<RawParsedEnv, "DB_POOL_MAX"> & {
  DB_POOL_MAX: number;
};

export interface StartupValidationReport {
  env: AppEnv;
  warnings: string[];
}

export const TRACKED_ENV_KEYS = [
  "NODE_ENV",
  "DATABASE_URL",
  "SHADOW_DATABASE_URL",
  "DB_POOL_MAX",
  "DB_POOL_CONNECT_TIMEOUT_MS",
  "DB_POOL_IDLE_TIMEOUT_MS",
  "DB_POOL_STATEMENT_TIMEOUT_MS",
  "DB_POOL_QUERY_TIMEOUT_MS",
  "DB_HEALTH_TIMEOUT_MS",
  "APP_URL",
  "TRUST_PROXY",
  "SESSION_SECRET",
  "INVITATION_HMAC_SECRET",
  "SESSION_TTL_HOURS",
  "AUTH_RATE_LIMIT_MAX_ATTEMPTS",
  "AUTH_RATE_LIMIT_WINDOW_SECONDS",
  "MEDIA_STORAGE_PROVIDER",
  "LOCAL_UPLOAD_DIR",
  "MEDIA_MAX_FILE_BYTES",
  "LOG_LEVEL",
  "ENABLE_TEST_ENDPOINTS",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "EMAIL_DAILY_QUOTA",
  "MAGNIFICATE_OPENING_AT",
  "SEED_ADMIN_PASSWORD",
] as const;

let cachedEnv: AppEnv | null = null;
let cachedEnvSignature: string | null = null;

export function buildEnvSignature(raw: NodeJS.ProcessEnv): string {
  return JSON.stringify(TRACKED_ENV_KEYS.map((key) => raw[key] ?? null));
}

function parseAppEnvFromRaw(raw: NodeJS.ProcessEnv): AppEnv {
  const parsed = rawEnvSchema.safeParse({
    NODE_ENV: emptyToUndefined(raw.NODE_ENV),
    DATABASE_URL: raw.DATABASE_URL ?? "",
    SHADOW_DATABASE_URL: emptyToUndefined(raw.SHADOW_DATABASE_URL),
    DB_POOL_MAX: emptyToUndefined(raw.DB_POOL_MAX),
    DB_POOL_CONNECT_TIMEOUT_MS: emptyToUndefined(
      raw.DB_POOL_CONNECT_TIMEOUT_MS
    ),
    DB_POOL_IDLE_TIMEOUT_MS: emptyToUndefined(raw.DB_POOL_IDLE_TIMEOUT_MS),
    DB_POOL_STATEMENT_TIMEOUT_MS: emptyToUndefined(
      raw.DB_POOL_STATEMENT_TIMEOUT_MS
    ),
    DB_POOL_QUERY_TIMEOUT_MS: emptyToUndefined(raw.DB_POOL_QUERY_TIMEOUT_MS),
    DB_HEALTH_TIMEOUT_MS: emptyToUndefined(raw.DB_HEALTH_TIMEOUT_MS),
    APP_URL: emptyToUndefined(raw.APP_URL) ?? "http://localhost:3000",
    TRUST_PROXY: emptyToUndefined(raw.TRUST_PROXY),
    SESSION_SECRET: raw.SESSION_SECRET ?? "",
    INVITATION_HMAC_SECRET: raw.INVITATION_HMAC_SECRET ?? "",
    SESSION_TTL_HOURS: emptyToUndefined(raw.SESSION_TTL_HOURS),
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: emptyToUndefined(
      raw.AUTH_RATE_LIMIT_MAX_ATTEMPTS
    ),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: emptyToUndefined(
      raw.AUTH_RATE_LIMIT_WINDOW_SECONDS
    ),
    MEDIA_STORAGE_PROVIDER: emptyToUndefined(raw.MEDIA_STORAGE_PROVIDER),
    LOCAL_UPLOAD_DIR: emptyToUndefined(raw.LOCAL_UPLOAD_DIR),
    MEDIA_MAX_FILE_BYTES: emptyToUndefined(raw.MEDIA_MAX_FILE_BYTES),
    LOG_LEVEL: emptyToUndefined(raw.LOG_LEVEL),
    ENABLE_TEST_ENDPOINTS: emptyToUndefined(raw.ENABLE_TEST_ENDPOINTS),
    RESEND_API_KEY: emptyToUndefined(raw.RESEND_API_KEY),
    EMAIL_FROM: emptyToUndefined(raw.EMAIL_FROM),
    EMAIL_DAILY_QUOTA: emptyToUndefined(raw.EMAIL_DAILY_QUOTA),
    MAGNIFICATE_OPENING_AT: emptyToUndefined(raw.MAGNIFICATE_OPENING_AT),
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${sanitizeValidationMessage(i.message)}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const rawData = parsed.data;
  if (rawData.NODE_ENV === "production") {
    if (
      isPlaceholderSecret(rawData.SESSION_SECRET) ||
      isPlaceholderSecret(rawData.INVITATION_HMAC_SECRET)
    ) {
      throw new Error(
        "Production environment cannot use placeholder SESSION_SECRET or INVITATION_HMAC_SECRET."
      );
    }
    if (rawData.SESSION_SECRET === rawData.INVITATION_HMAC_SECRET) {
      throw new Error(
        "Production environment requires distinct SESSION_SECRET and INVITATION_HMAC_SECRET values."
      );
    }
  }

  const resolvedPoolMax =
    rawData.DB_POOL_MAX ??
    (rawData.NODE_ENV === "production"
      ? PROVISIONAL_PRODUCTION_DB_POOL_MAX
      : DEFAULT_NON_PROD_DB_POOL_MAX);

  return {
    ...rawData,
    DB_POOL_MAX: resolvedPoolMax,
  };
}

export function getEnv(): AppEnv {
  const sig = buildEnvSignature(process.env);
  if (cachedEnv && cachedEnvSignature === sig) {
    return cachedEnv;
  }

  const data = parseAppEnvFromRaw(process.env);
  cachedEnv = data;
  cachedEnvSignature = sig;
  return data;
}

/**
 * Lazy runtime boot preflight intended for Node server startup (`src/instrumentation.ts` in T3.7).
 * Never runs on module import, keeping `next build`, Edge bundles, and DB-less static prerender safe.
 *
 * Owner decision: Missing or partial Resend credentials (`RESEND_API_KEY` / `EMAIL_FROM`) emit a
 * visible operational warning at startup rather than blocking server boot; paired credentials
 * remain strictly required when attempting live transactional email delivery.
 */
export function runStartupValidation(
  raw: NodeJS.ProcessEnv = process.env
): StartupValidationReport {
  const env = raw === process.env ? getEnv() : parseAppEnvFromRaw(raw);
  const warnings: string[] = [];

  if (env.NODE_ENV === "production") {
    const parsedAppUrl = new URL(env.APP_URL);
    if (
      parsedAppUrl.protocol !== "https:" ||
      isLoopbackOrLocalhostHostname(parsedAppUrl.hostname)
    ) {
      throw new Error(
        "Production startup validation failed: APP_URL must use https:// and a non-localhost, non-loopback hostname."
      );
    }

    if (env.ENABLE_TEST_ENDPOINTS) {
      throw new Error(
        "Production startup validation failed: ENABLE_TEST_ENDPOINTS must be false in production."
      );
    }

    if (emptyToUndefined(raw.SEED_ADMIN_PASSWORD) !== undefined) {
      throw new Error(
        "Production startup validation failed: SEED_ADMIN_PASSWORD must not be set in production."
      );
    }

    if (!env.TRUST_PROXY) {
      const proxyWarning =
        "TRUST_PROXY is false in production; set TRUST_PROXY=true when running behind Nginx or Caddy.";
      warnings.push(proxyWarning);
      logger.warn(proxyWarning, { trustProxy: false });
    }
  }

  const hasApiKey = Boolean(env.RESEND_API_KEY);
  const hasFromAddress = Boolean(env.EMAIL_FROM);
  const paired = hasApiKey && hasFromAddress;

  if (env.NODE_ENV === "production" && !paired) {
    const resendWarning =
      "Email delivery not fully configured at startup; RESEND_API_KEY and EMAIL_FROM must both be set before sending live transactional emails.";
    warnings.push(resendWarning);
    logger.warn(resendWarning, {
      hasApiKey,
      hasFromAddress,
      paired,
    });
  } else if (env.NODE_ENV !== "production" && hasApiKey !== hasFromAddress) {
    const partialResendWarning =
      "Partial Resend email configuration detected; set both RESEND_API_KEY and EMAIL_FROM to enable live email delivery.";
    warnings.push(partialResendWarning);
    logger.warn(partialResendWarning, {
      hasApiKey,
      hasFromAddress,
      paired,
    });
  }

  return { env, warnings };
}

export function isTestEndpointsEnabled(): boolean {
  const env = getEnv();
  if (env.NODE_ENV === "production") {
    return false;
  }
  return env.ENABLE_TEST_ENDPOINTS;
}

export function resetEnvCacheForTesting(): void {
  cachedEnv = null;
  cachedEnvSignature = null;
}
