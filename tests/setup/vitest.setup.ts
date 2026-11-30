import fs from "node:fs";
import path from "node:path";
import { resetEnvCacheForTesting } from "../../src/lib/env";
import { sanitizeAmbientTestEnvironment } from "./db-isolation-guard";

if (!process.env.NODE_ENV) {
  Object.assign(process.env, { NODE_ENV: "test" });
}

const prismaDevRoot = path.resolve(process.cwd(), ".prisma-dev", "vitest");
const localAppData = path.join(prismaDevRoot, "local");
const appData = path.join(prismaDevRoot, "roaming");
fs.mkdirSync(localAppData, { recursive: true });
fs.mkdirSync(appData, { recursive: true });
process.env.LOCALAPPDATA = localAppData;
process.env.APPDATA = appData;

// Never inherit ambient host DATABASE_URL / SHADOW_DATABASE_URL / PG* variables.
sanitizeAmbientTestEnvironment(process.env);
process.env.APP_URL = process.env.APP_URL ?? "http://127.0.0.1:3100";
process.env.SESSION_SECRET =
  process.env.SESSION_SECRET ??
  "test-session-secret-0123456789abcdef0123456789abcdef";
process.env.INVITATION_HMAC_SECRET =
  process.env.INVITATION_HMAC_SECRET ??
  "test-invitation-hmac-secret-0123456789abcdef01234567";
process.env.LOCAL_UPLOAD_DIR = path.join("storage", "test-uploads");
process.env.MEDIA_MAX_FILE_BYTES = "1048576";
process.env.LOG_LEVEL = "error";
process.env.ENABLE_TEST_ENDPOINTS = "true";
process.env.AUTH_RATE_LIMIT_MAX_ATTEMPTS = "5";
process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS = "60";
resetEnvCacheForTesting();
