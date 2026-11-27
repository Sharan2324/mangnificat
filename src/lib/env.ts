import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SHADOW_DATABASE_URL: z.string().optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  INVITATION_HMAC_SECRET: z
    .string()
    .min(32, "INVITATION_HMAC_SECRET must be at least 32 characters"),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  AUTH_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(200).default(10),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .min(10)
    .max(86400)
    .default(900),
  MEDIA_STORAGE_PROVIDER: z.enum(["local"]).default("local"),
  LOCAL_UPLOAD_DIR: z.string().min(1).default("storage/uploads"),
  MEDIA_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(25 * 1024 * 1024)
    .default(5 * 1024 * 1024),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  ENABLE_TEST_ENDPOINTS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  EMAIL_DAILY_QUOTA: z.coerce.number().int().min(1).max(10_000).default(80),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;
let cachedEnvSignature: string | null = null;

function buildEnvSignature(raw: NodeJS.ProcessEnv): string {
  return [
    raw.NODE_ENV,
    raw.DATABASE_URL,
    raw.APP_URL,
    raw.TRUST_PROXY,
    raw.SESSION_SECRET,
    raw.INVITATION_HMAC_SECRET,
    raw.LOCAL_UPLOAD_DIR,
    raw.MEDIA_MAX_FILE_BYTES,
    raw.LOG_LEVEL,
    raw.ENABLE_TEST_ENDPOINTS,
    raw.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    raw.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    raw.SESSION_TTL_HOURS,
    raw.RESEND_API_KEY,
    raw.EMAIL_FROM,
    raw.EMAIL_DAILY_QUOTA,
  ].join("|");
}

export function getEnv(): AppEnv {
  const sig = buildEnvSignature(process.env);
  if (cachedEnv && cachedEnvSignature === sig) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    SHADOW_DATABASE_URL: process.env.SHADOW_DATABASE_URL || undefined,
    APP_URL: process.env.APP_URL || "http://localhost:3000",
    TRUST_PROXY: process.env.TRUST_PROXY,
    SESSION_SECRET: process.env.SESSION_SECRET,
    INVITATION_HMAC_SECRET: process.env.INVITATION_HMAC_SECRET,
    SESSION_TTL_HOURS: process.env.SESSION_TTL_HOURS,
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    AUTH_RATE_LIMIT_WINDOW_SECONDS: process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    MEDIA_STORAGE_PROVIDER: process.env.MEDIA_STORAGE_PROVIDER,
    LOCAL_UPLOAD_DIR: process.env.LOCAL_UPLOAD_DIR,
    MEDIA_MAX_FILE_BYTES: process.env.MEDIA_MAX_FILE_BYTES,
    LOG_LEVEL: process.env.LOG_LEVEL,
    ENABLE_TEST_ENDPOINTS: process.env.ENABLE_TEST_ENDPOINTS,
    RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() || undefined,
    EMAIL_FROM: process.env.EMAIL_FROM?.trim() || undefined,
    EMAIL_DAILY_QUOTA: process.env.EMAIL_DAILY_QUOTA,
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === "production") {
    if (
      data.SESSION_SECRET.includes("replace-with") ||
      data.INVITATION_HMAC_SECRET.includes("replace-with")
    ) {
      throw new Error(
        "Production environment cannot use placeholder SESSION_SECRET or INVITATION_HMAC_SECRET."
      );
    }
  }

  cachedEnv = data;
  cachedEnvSignature = sig;
  return data;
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
