export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MAX_REDACTION_DEPTH = 6;
const MAX_CAUSE_DEPTH = 3;
const MAX_ARRAY_ITEMS = 50;
const MAX_OBJECT_KEYS = 100;
const MAX_DEV_STACK_FRAMES = 8;
const MAX_STRING_LENGTH = 2_048;

type RedactionMode = "audit" | "operational";

const HTML_MARKUP_RE =
  /(?:<!doctype\s+html\b|<(?:html|head|body|script|style|iframe|object|embed|form|input|svg|template|meta|link)\b[^>]{0,200}>|<(?:div|p|span|a|table|tr|td|th|ul|ol|li|section|article|main|header|footer|h[1-6]|button|label|textarea|select)\b[^>]{0,200}>[^<]{0,500}<\/(?:div|p|span|a|table|tr|td|th|ul|ol|li|section|article|main|header|footer|h[1-6]|button|label|textarea|select)>)/i;

const PEM_PRIVATE_KEY_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi;

const OCI_PAR_FULL_URL_RE =
  /https?:\/\/[^\s"'`<>]*objectstorage[^\s"'`<>]*\/p\/[^\s"'`<>]+/gi;

const OCI_PAR_PATH_RE =
  /\/p\/[A-Za-z0-9._~+/=%-]+\/n\/[^/\s"'`<>]+\/b\/[^/\s"'`<>]+\/o\/[^\s"'`<>]*/gi;

const DB_CONNECTION_URL_RE =
  /(?<![A-Za-z0-9+.-])(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|smtps?):\/\/[^\s"'`<>]+/gi;

const EMBEDDED_URL_CREDENTIALS_RE =
  /(?<![A-Za-z0-9+.-])([a-z][a-z0-9+.-]*:\/\/)[^\s"'`<>\/]+@([A-Za-z0-9._~:-]+(?:[/?#][^\s"'`<>]*)?)/gi;

const SENSITIVE_QUERY_PARAM_RE =
  /([?&](?:token|raw_?token|access_?token|refresh_?token|id_?token|reset_?token|invite_?token|invitation_?token|upload_?token|session_?token|csrf_?token|par|secret|password|passwd|pwd|api_?key|key|sig|signature|x-amz-signature|x-amz-credential|x-amz-security-token)=)[^&\s"'`<>#]+/gi;

const AUTH_SCHEME_TOKEN_RE =
  /\b(Bearer|Basic|Digest)\s+[A-Za-z0-9._~+/=-]{6,}/gi;

const JWT_COMPACT_RE =
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

const RESEND_API_KEY_RE = /\bre_[A-Za-z0-9_]{8,}\b/g;

const PROVIDER_API_KEY_RE =
  /\b(?:sk_(?:live|test)_[A-Za-z0-9]{8,}|rk_(?:live|test)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9_]{8,}|gh[pousr]_[A-Za-z0-9]{16,})\b/g;

const INLINE_SECRET_ASSIGNMENT_RE =
  /\b(password(?:_?hash)?|passwd|pwd|secret|api_?key|raw_?token|access_?token|refresh_?token|session_?secret|invitation_?hmac_?secret)\s*(=|:)\s*(?:'[^']*'|"[^"]*"|[^\s,;)"']+)/gi;

const INLINE_EMAIL_RE =
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const FILE_URI_PATH_RE = /\bfile:\/\/\/[^\s"'):]+/gi;
const WINDOWS_BACKSLASH_PATH_RE =
  /\b[A-Za-z]:\\(?:[^\\\s"'):]+\\)*[^\\\s"'):]+/g;
const WINDOWS_SLASH_PATH_RE =
  /\b[A-Za-z]:\/(?:[^/\s"'):]+\/)+[^/\s"'):]+/g;
const POSIX_SYSTEM_PATH_RE =
  /(?<![A-Za-z0-9_.-])\/(?:home|Users|root|etc|var|tmp|opt|srv|usr|proc|private)\/[^\s"'):]+/g;

/**
 * Intentionally reads `process.env` directly without calling `getEnv()` so structured
 * logging stays operational even when environment schema validation fails at startup.
 */
function getConfiguredLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL;
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  return process.env.NODE_ENV === "test" ? "warn" : "info";
}

function normalizeFieldKey(key: string): string {
  return key.toLowerCase().replace(/[-_\s.]/g, "");
}

function isNonSecretMetricSuffix(normalizedKey: string): boolean {
  return (
    normalizedKey.endsWith("count") ||
    normalizedKey.endsWith("length") ||
    normalizedKey.endsWith("ttl") ||
    normalizedKey.endsWith("ttlhours") ||
    normalizedKey.endsWith("windowseconds") ||
    normalizedKey.endsWith("maxattempts") ||
    normalizedKey.endsWith("expiresat") ||
    normalizedKey.endsWith("status")
  );
}

function isBooleanPresenceFlag(normalizedKey: string, value: unknown): boolean {
  return (
    typeof value === "boolean" &&
    /^(?:has|is|can|should|paired|allow|enable)/.test(normalizedKey)
  );
}

function isSensitiveSecretKey(normalizedKey: string, value: unknown): boolean {
  if (isBooleanPresenceFlag(normalizedKey, value)) {
    return false;
  }
  if (
    typeof value === "number" &&
    isNonSecretMetricSuffix(normalizedKey)
  ) {
    return false;
  }

  return (
    normalizedKey.includes("password") ||
    normalizedKey.includes("passphrase") ||
    normalizedKey === "passwd" ||
    normalizedKey === "pwd" ||
    normalizedKey.includes("secret") ||
    (normalizedKey.includes("token") && !isNonSecretMetricSuffix(normalizedKey)) ||
    normalizedKey === "cookie" ||
    normalizedKey === "cookies" ||
    normalizedKey === "setcookie" ||
    normalizedKey.endsWith("cookie") ||
    normalizedKey === "authorization" ||
    normalizedKey === "proxyauthorization" ||
    normalizedKey === "authheader" ||
    normalizedKey.includes("apikey") ||
    normalizedKey.includes("credential") ||
    normalizedKey.includes("privatekey") ||
    normalizedKey.includes("signingkey") ||
    normalizedKey.includes("encryptionkey") ||
    normalizedKey.includes("secretkey") ||
    normalizedKey.includes("hmackey") ||
    normalizedKey.includes("envelope") ||
    normalizedKey === "databaseurl" ||
    normalizedKey === "shadowdatabaseurl" ||
    normalizedKey === "directurl" ||
    normalizedKey === "dburl" ||
    normalizedKey.includes("connectionstring") ||
    normalizedKey.includes("connectionuri") ||
    normalizedKey.includes("parurl") ||
    normalizedKey.includes("ocipar") ||
    normalizedKey.includes("preauthenticated") ||
    normalizedKey.includes("presignedurl") ||
    normalizedKey.includes("signedurl") ||
    normalizedKey.includes("uploadurl")
  );
}

function isHtmlMarkupKey(normalizedKey: string): boolean {
  return (
    normalizedKey === "html" ||
    normalizedKey === "rawhtml" ||
    normalizedKey === "emailhtml" ||
    normalizedKey === "htmlbody" ||
    normalizedKey === "htmlcontent" ||
    normalizedKey === "emailbody" ||
    normalizedKey === "rawbody" ||
    normalizedKey === "markup" ||
    normalizedKey === "svg"
  );
}

export function maskEmailAddress(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0 || atIndex >= trimmed.length - 1) {
    return "[REDACTED_EMAIL]";
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (!domain.includes(".")) {
    return "[REDACTED_EMAIL]";
  }
  return `${local[0]}***@${domain.toLowerCase()}`;
}

export function sanitizeFilesystemPaths(input: string): string {
  return input
    .replace(FILE_URI_PATH_RE, "[REDACTED_PATH]")
    .replace(WINDOWS_BACKSLASH_PATH_RE, "[REDACTED_PATH]")
    .replace(WINDOWS_SLASH_PATH_RE, "[REDACTED_PATH]")
    .replace(POSIX_SYSTEM_PATH_RE, "[REDACTED_PATH]");
}

export function scrubSensitiveString(
  input: string,
  mode: RedactionMode = "audit"
): string {
  if (!input) {
    return input;
  }

  const bounded =
    input.length > MAX_STRING_LENGTH * 2
      ? `${input.slice(0, MAX_STRING_LENGTH * 2)}...[Truncated]`
      : input;

  if (HTML_MARKUP_RE.test(bounded.slice(0, MAX_STRING_LENGTH))) {
    return "[REDACTED_HTML]";
  }

  let scrubbed = bounded
    .replace(PEM_PRIVATE_KEY_RE, "[REDACTED_PRIVATE_KEY]")
    .replace(OCI_PAR_FULL_URL_RE, "[REDACTED_PAR_URL]")
    .replace(OCI_PAR_PATH_RE, "[REDACTED_PAR_URL]")
    .replace(DB_CONNECTION_URL_RE, "[REDACTED_DB_URL]")
    .replace(EMBEDDED_URL_CREDENTIALS_RE, "$1[REDACTED_CREDENTIALS]@$2")
    .replace(SENSITIVE_QUERY_PARAM_RE, "$1[REDACTED]")
    .replace(AUTH_SCHEME_TOKEN_RE, "$1 [REDACTED]")
    .replace(JWT_COMPACT_RE, "[REDACTED_TOKEN]")
    .replace(RESEND_API_KEY_RE, "[REDACTED_RESEND_KEY]")
    .replace(PROVIDER_API_KEY_RE, "[REDACTED_API_KEY]")
    .replace(INLINE_SECRET_ASSIGNMENT_RE, "$1$2[REDACTED]");

  if (mode === "operational") {
    scrubbed = scrubbed.replace(INLINE_EMAIL_RE, (match) =>
      maskEmailAddress(match)
    );
  }

  if (scrubbed.length > MAX_STRING_LENGTH) {
    return `${scrubbed.slice(0, MAX_STRING_LENGTH)}...[Truncated]`;
  }

  return scrubbed;
}

function sanitizeDevStackTrace(
  stack: string,
  mode: RedactionMode
): string | undefined {
  if (process.env.NODE_ENV === "production") {
    return undefined;
  }

  const lines = stack
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at "))
    .slice(0, MAX_DEV_STACK_FRAMES)
    .map((frame) => scrubSensitiveString(sanitizeFilesystemPaths(frame), mode));

  return lines.length > 0 ? lines.join("\n") : undefined;
}

function redactOperationalFieldByKey(
  normalizedKey: string,
  rawValue: unknown
): { handled: true; redactedValue: unknown } | { handled: false } {
  if (rawValue === null || rawValue === undefined) {
    return { handled: false };
  }

  if (
    normalizedKey === "sessionid" ||
    normalizedKey === "sid"
  ) {
    return { handled: true, redactedValue: "[REDACTED]" };
  }

  if (
    normalizedKey === "email" ||
    normalizedKey.endsWith("email") ||
    normalizedKey === "replyto"
  ) {
    if (typeof rawValue === "string") {
      return {
        handled: true,
        redactedValue: rawValue.replace(INLINE_EMAIL_RE, (m) =>
          maskEmailAddress(m)
        ) === rawValue
          ? maskEmailAddress(rawValue)
          : scrubSensitiveString(rawValue, "operational"),
      };
    }
    return { handled: true, redactedValue: "[REDACTED_EMAIL]" };
  }

  if (
    normalizedKey === "phone" ||
    normalizedKey === "phonenumber" ||
    normalizedKey === "mobile" ||
    normalizedKey === "mobilenumber" ||
    normalizedKey === "contactnumber" ||
    normalizedKey === "studentidentifier" ||
    normalizedKey === "studentid" ||
    normalizedKey === "collegeid" ||
    normalizedKey === "registernumber" ||
    normalizedKey === "registrationnumber" ||
    normalizedKey === "rollnumber" ||
    normalizedKey === "admissionnumber" ||
    normalizedKey === "employeeid" ||
    normalizedKey === "fullname" ||
    normalizedKey === "studentname" ||
    normalizedKey === "inviteename" ||
    normalizedKey === "recipientname" ||
    normalizedKey === "authorname" ||
    normalizedKey === "displayname" ||
    normalizedKey === "membername" ||
    (normalizedKey === "name" && typeof rawValue === "string")
  ) {
    return { handled: true, redactedValue: "[REDACTED_PII]" };
  }

  if (
    normalizedKey === "ip" ||
    normalizedKey === "ipaddress" ||
    normalizedKey === "clientip" ||
    normalizedKey === "remoteaddress" ||
    normalizedKey === "xforwardedfor" ||
    normalizedKey === "xrealip"
  ) {
    return { handled: true, redactedValue: "[REDACTED_IP]" };
  }

  if (normalizedKey === "useragent") {
    return { handled: true, redactedValue: "[REDACTED_UA]" };
  }

  return { handled: false };
}

function safeReadProperty(
  target: object,
  key: string
): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: (target as Record<string, unknown>)[key] };
  } catch {
    return { ok: false };
  }
}

function redactErrorInstance(
  err: Error,
  mode: RedactionMode,
  depth: number,
  causeDepth: number,
  ancestors: WeakSet<object>
): Record<string, unknown> {
  const nameRead = safeReadProperty(err, "name");
  const rawName =
    nameRead.ok && typeof nameRead.value === "string"
      ? nameRead.value
      : "Error";
  const safeName = scrubSensitiveString(
    sanitizeFilesystemPaths(rawName),
    mode
  );

  const msgRead = safeReadProperty(err, "message");
  const rawMessage = msgRead.ok
    ? typeof msgRead.value === "string"
      ? msgRead.value
      : ""
    : "[Unreadable]";
  const safeMessage = scrubSensitiveString(
    sanitizeFilesystemPaths(rawMessage),
    mode
  );

  const serialized: Record<string, unknown> = {
    name: safeName,
    message: safeMessage,
  };

  const codeRead = safeReadProperty(err, "code");
  if (
    codeRead.ok &&
    (typeof codeRead.value === "string" || typeof codeRead.value === "number")
  ) {
    serialized.code =
      typeof codeRead.value === "string"
        ? scrubSensitiveString(codeRead.value, mode)
        : codeRead.value;
  }

  const statusRead = safeReadProperty(err, "statusCode");
  if (statusRead.ok && typeof statusRead.value === "number") {
    serialized.statusCode = statusRead.value;
  }

  const catRead = safeReadProperty(err, "errorCategory");
  if (catRead.ok && typeof catRead.value === "string") {
    serialized.errorCategory = catRead.value;
  }

  const dbCodeRead = safeReadProperty(err, "dbCode");
  if (dbCodeRead.ok && typeof dbCodeRead.value === "string") {
    serialized.dbCode = dbCodeRead.value;
  }

  const stackRead = safeReadProperty(err, "stack");
  if (stackRead.ok && typeof stackRead.value === "string") {
    const safeStack = sanitizeDevStackTrace(stackRead.value, mode);
    if (safeStack !== undefined) {
      serialized.stack = safeStack;
    }
  }

  const causeRead = safeReadProperty(err, "cause");
  if (!causeRead.ok) {
    serialized.cause = "[Unreadable]";
  } else if (causeRead.value !== undefined) {
    const causeVal = causeRead.value;
    if (causeDepth >= MAX_CAUSE_DEPTH) {
      serialized.cause = "[Truncated]";
    } else if (causeVal instanceof Error && typeof causeVal === "object") {
      if (ancestors.has(causeVal)) {
        serialized.cause = "[Circular]";
      } else {
        ancestors.add(causeVal);
        try {
          serialized.cause = redactErrorInstance(
            causeVal,
            mode,
            depth + 1,
            causeDepth + 1,
            ancestors
          );
        } finally {
          ancestors.delete(causeVal);
        }
      }
    } else {
      serialized.cause = redactInternal(
        causeVal,
        mode,
        depth + 1,
        causeDepth + 1,
        ancestors
      );
    }
  }

  return serialized;
}

function redactInternal(
  value: unknown,
  mode: RedactionMode,
  depth: number,
  causeDepth: number,
  ancestors: WeakSet<object>
): unknown {
  if (depth > MAX_REDACTION_DEPTH) {
    return "[Truncated]";
  }

  if (value === null || value === undefined || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }

  if (typeof value === "bigint" || typeof value === "symbol") {
    return value.toString();
  }

  if (typeof value === "function") {
    return "[Function]";
  }

  if (typeof value === "string") {
    return scrubSensitiveString(value, mode);
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "[Invalid Date]" : value.toISOString();
  }

  if (value instanceof URL) {
    return scrubSensitiveString(value.toString(), mode);
  }

  if (value instanceof RegExp) {
    return value.toString();
  }

  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
    return "[BinaryData]";
  }

  if (typeof value === "object") {
    if (ancestors.has(value)) {
      return "[Circular]";
    }

    ancestors.add(value);
    try {
      if (value instanceof Error) {
        return redactErrorInstance(value, mode, depth, causeDepth, ancestors);
      }

      if (Array.isArray(value)) {
        const sliced = value.slice(0, MAX_ARRAY_ITEMS);
        const mapped = sliced.map((item) =>
          redactInternal(item, mode, depth + 1, causeDepth, ancestors)
        );
        if (value.length > MAX_ARRAY_ITEMS) {
          mapped.push(`[...${value.length - MAX_ARRAY_ITEMS} more items]`);
        }
        return mapped;
      }

      if (value instanceof Set) {
        const items = Array.from(value).slice(0, MAX_ARRAY_ITEMS);
        const mapped = items.map((item) =>
          redactInternal(item, mode, depth + 1, causeDepth, ancestors)
        );
        if (value.size > MAX_ARRAY_ITEMS) {
          mapped.push(`[...${value.size - MAX_ARRAY_ITEMS} more items]`);
        }
        return mapped;
      }

      if (value instanceof Map) {
        const out: Record<string, unknown> = {};
        let count = 0;
        for (const [rawKey, rawVal] of value.entries()) {
          if (count >= MAX_OBJECT_KEYS) {
            out.__truncatedKeys = value.size - MAX_OBJECT_KEYS;
            break;
          }
          const strKey = String(rawKey);
          out[strKey] = redactKeyValuePair(
            strKey,
            rawVal,
            mode,
            depth,
            causeDepth,
            ancestors
          );
          count += 1;
        }
        return out;
      }

      let keys: string[];
      try {
        keys = Object.keys(value);
      } catch {
        return "[Unreadable]";
      }
      const out: Record<string, unknown> = {};
      const limit = Math.min(keys.length, MAX_OBJECT_KEYS);
      for (let i = 0; i < limit; i += 1) {
        const k = keys[i]!;
        const prop = safeReadProperty(value, k);
        if (!prop.ok) {
          out[k] = "[Unreadable]";
        } else {
          out[k] = redactKeyValuePair(
            k,
            prop.value,
            mode,
            depth,
            causeDepth,
            ancestors
          );
        }
      }
      if (keys.length > MAX_OBJECT_KEYS) {
        out.__truncatedKeys = keys.length - MAX_OBJECT_KEYS;
      }
      return out;
    } finally {
      ancestors.delete(value);
    }
  }

  return String(value);
}

function redactKeyValuePair(
  key: string,
  value: unknown,
  mode: RedactionMode,
  depth: number,
  causeDepth: number,
  ancestors: WeakSet<object>
): unknown {
  const normalizedKey = normalizeFieldKey(key);

  if (isSensitiveSecretKey(normalizedKey, value)) {
    return "[REDACTED]";
  }

  if (isHtmlMarkupKey(normalizedKey)) {
    if (value === null || value === undefined) {
      return value;
    }
    return "[REDACTED_HTML]";
  }

  if (mode === "operational") {
    const piiResult = redactOperationalFieldByKey(normalizedKey, value);
    if (piiResult.handled) {
      return piiResult.redactedValue;
    }
  }

  return redactInternal(value, mode, depth + 1, causeDepth, ancestors);
}

/**
 * Recursive secret, credential, connection-URL, token, OCI PAR, HTML, and Error/stack
 * redaction used for persistent `AuditLog` metadata and general data sanitization.
 * Preserves `email` fields intact for administrative audit trail accountability.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  return redactInternal(value, "audit", depth, 0, new WeakSet<object>());
}

/**
 * Operational log redaction (`logger.*` stdout/stderr): applies all `redactSensitiveData`
 * protections PLUS member/student PII minimization (masks email addresses, redacts names,
 * phone numbers, college/student IDs, IP addresses, User-Agents, and session IDs).
 */
export function redactOperationalData(value: unknown, depth = 0): unknown {
  return redactInternal(value, "operational", depth, 0, new WeakSet<object>());
}

function writeLog(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>
) {
  try {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[getConfiguredLevel()]) {
      return;
    }

    const safeMessage = scrubSensitiveString(
      sanitizeFilesystemPaths(message),
      "operational"
    );

    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message: safeMessage,
      ...(context
        ? { context: redactOperationalData(context) as Record<string, unknown> }
        : {}),
    };

    const line = JSON.stringify(entry);
    if (level === "error") {
      console.error(line);
    } else if (level === "warn") {
      console.warn(line);
    } else {
      console.log(line);
    }
  } catch {
    try {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: "error",
          message: "Logger serialization failure",
        })
      );
    } catch {
      // Never allow console transport failures to propagate into business logic.
    }
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) =>
    writeLog("debug", message, context),
  info: (message: string, context?: Record<string, unknown>) =>
    writeLog("info", message, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    writeLog("warn", message, context),
  error: (message: string, context?: Record<string, unknown>) =>
    writeLog("error", message, context),
};
