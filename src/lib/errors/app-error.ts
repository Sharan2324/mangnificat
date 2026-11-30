import { ZodError } from "zod";
import {
  redactOperationalData,
  scrubSensitiveString,
} from "@/lib/logging/logger";

export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR";

export type DatabaseErrorCategory =
  | "DB_UNIQUE_CONFLICT"
  | "DB_FOREIGN_KEY_CONSTRAINT"
  | "DB_CHECK_OR_NULL_CONSTRAINT"
  | "DB_RECORD_NOT_FOUND"
  | "DB_DATA_VALIDATION"
  | "DB_TX_CONFLICT"
  | "DB_TIMEOUT"
  | "DB_POOL_EXHAUSTED"
  | "DB_UNAVAILABLE"
  | "DB_INTERNAL";

export type OperationalErrorCategory =
  | DatabaseErrorCategory
  | "VALIDATION"
  | "AUTH"
  | "PERMISSION"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMIT"
  | "BAD_REQUEST"
  | "INTERNAL";

export interface DatabaseErrorClassification {
  readonly category: DatabaseErrorCategory;
  readonly statusCode: number;
  readonly appCode: AppErrorCode;
  readonly clientMessage: string;
  readonly expose: boolean;
  readonly dbCode?: string;
}

function defaultCategoryForCode(code: AppErrorCode): OperationalErrorCategory {
  switch (code) {
    case "VALIDATION_ERROR":
      return "VALIDATION";
    case "UNAUTHORIZED":
      return "AUTH";
    case "FORBIDDEN":
      return "PERMISSION";
    case "NOT_FOUND":
      return "NOT_FOUND";
    case "CONFLICT":
      return "CONFLICT";
    case "RATE_LIMITED":
      return "RATE_LIMIT";
    case "BAD_REQUEST":
      return "BAD_REQUEST";
    case "INTERNAL_ERROR":
      return "INTERNAL";
  }
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: AppErrorCode;
  public readonly details?: Record<string, string[]>;
  public readonly expose: boolean;
  public readonly errorCategory: OperationalErrorCategory;
  public readonly dbCode?: string;

  constructor(options: {
    message: string;
    statusCode: number;
    code: AppErrorCode;
    details?: Record<string, string[]>;
    expose?: boolean;
    errorCategory?: OperationalErrorCategory;
    dbCode?: string;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "AppError";
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.expose = options.expose ?? options.statusCode < 500;
    this.errorCategory =
      options.errorCategory ?? defaultCategoryForCode(options.code);
    this.dbCode = options.dbCode;
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "Validation failed",
    details?: Record<string, string[]>
  ) {
    super({
      message,
      statusCode: 400,
      code: "VALIDATION_ERROR",
      details,
      expose: true,
      errorCategory: "VALIDATION",
    });
    this.name = "ValidationError";
  }
}

export class BadRequestError extends AppError {
  constructor(
    message = "Bad request",
    meta?: { errorCategory?: OperationalErrorCategory; dbCode?: string; cause?: unknown }
  ) {
    super({
      message,
      statusCode: 400,
      code: "BAD_REQUEST",
      expose: true,
      errorCategory: meta?.errorCategory ?? "BAD_REQUEST",
      dbCode: meta?.dbCode,
      cause: meta?.cause,
    });
    this.name = "BadRequestError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super({
      message,
      statusCode: 401,
      code: "UNAUTHORIZED",
      expose: true,
      errorCategory: "AUTH",
    });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super({
      message,
      statusCode: 403,
      code: "FORBIDDEN",
      expose: true,
      errorCategory: "PERMISSION",
    });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(
    message = "Requested resource was not found",
    meta?: { errorCategory?: OperationalErrorCategory; dbCode?: string; cause?: unknown }
  ) {
    super({
      message,
      statusCode: 404,
      code: "NOT_FOUND",
      expose: true,
      errorCategory: meta?.errorCategory ?? "NOT_FOUND",
      dbCode: meta?.dbCode,
      cause: meta?.cause,
    });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(
    message = "Resource already exists or conflicts with current state",
    meta?: { errorCategory?: OperationalErrorCategory; dbCode?: string; cause?: unknown }
  ) {
    super({
      message,
      statusCode: 409,
      code: "CONFLICT",
      expose: true,
      errorCategory: meta?.errorCategory ?? "CONFLICT",
      dbCode: meta?.dbCode,
      cause: meta?.cause,
    });
    this.name = "ConflictError";
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(
    retryAfterSeconds: number,
    message = "Too many requests. Please try again later."
  ) {
    super({
      message,
      statusCode: 429,
      code: "RATE_LIMITED",
      expose: true,
      errorCategory: "RATE_LIMIT",
    });
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function formatZodIssues(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    if (!details[key]) {
      details[key] = [];
    }
    details[key].push(scrubSensitiveString(issue.message, "operational"));
  }
  return details;
}

const PRISMA_CODE_RE = /^P[12]\d{3}$/;
const SQLSTATE_CODE_RE = /^[0-9A-Z]{5}$/;

const PRISMA_ERROR_NAMES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientInitializationError",
  "PrismaClientRustPanicError",
  "DriverAdapterError",
]);

const SOCKET_UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
]);

function internalDbClassification(
  category: DatabaseErrorCategory,
  dbCode?: string
): DatabaseErrorClassification {
  return {
    category,
    statusCode: 500,
    appCode: "INTERNAL_ERROR",
    clientMessage: "An unexpected internal error occurred",
    expose: false,
    ...(dbCode ? { dbCode } : {}),
  };
}

function classifySqlStateCode(
  sqlState: string,
  hasPostgresMarker: boolean
): DatabaseErrorClassification | null {
  if (!hasPostgresMarker) {
    return null;
  }

  switch (sqlState) {
    case "23505":
      return {
        category: "DB_UNIQUE_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "A record with that unique value already exists",
        expose: true,
        dbCode: sqlState,
      };
    case "23503":
      return {
        category: "DB_FOREIGN_KEY_CONSTRAINT",
        statusCode: 400,
        appCode: "BAD_REQUEST",
        clientMessage: "Referenced record does not exist",
        expose: true,
        dbCode: sqlState,
      };
    case "23502":
    case "23514":
      return internalDbClassification("DB_CHECK_OR_NULL_CONSTRAINT", sqlState);
    case "22P02":
    case "22001":
    case "22003":
    case "22007":
    case "22008":
    case "22012":
      return internalDbClassification("DB_DATA_VALIDATION", sqlState);
    case "40001":
    case "40P01":
    case "55P03":
      return {
        category: "DB_TX_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "Operation conflicted with a concurrent update. Please retry.",
        expose: true,
        dbCode: sqlState,
      };
    case "57014":
    case "25P03":
      return internalDbClassification("DB_TIMEOUT", sqlState);
    case "53300":
      return internalDbClassification("DB_POOL_EXHAUSTED", sqlState);
    case "57P01":
    case "57P02":
    case "57P03":
    case "28P01":
    case "28000":
    case "3D000":
      return internalDbClassification("DB_UNAVAILABLE", sqlState);
    default:
      break;
  }

  if (sqlState.startsWith("08")) {
    return internalDbClassification("DB_UNAVAILABLE", sqlState);
  }

  if (sqlState.startsWith("22")) {
    return internalDbClassification("DB_DATA_VALIDATION", sqlState);
  }

  if (
    sqlState.startsWith("42") ||
    sqlState.startsWith("53") ||
    sqlState.startsWith("54") ||
    sqlState.startsWith("58") ||
    sqlState.startsWith("XX")
  ) {
    return internalDbClassification("DB_INTERNAL", sqlState);
  }

  return null;
}

function classifyPrismaCode(
  code: string,
  nestedClassification: DatabaseErrorClassification | null
): DatabaseErrorClassification {
  switch (code) {
    case "P2002":
      return {
        category: "DB_UNIQUE_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "A record with that unique value already exists",
        expose: true,
        dbCode: code,
      };
    case "P2025":
    case "P2001":
    case "P2018":
      return {
        category: "DB_RECORD_NOT_FOUND",
        statusCode: 404,
        appCode: "NOT_FOUND",
        clientMessage: "Requested record was not found",
        expose: true,
        dbCode: code,
      };
    case "P2003":
    case "P2014":
      return {
        category: "DB_FOREIGN_KEY_CONSTRAINT",
        statusCode: 400,
        appCode: "BAD_REQUEST",
        clientMessage: "Referenced record does not exist",
        expose: true,
        dbCode: code,
      };
    case "P2011":
      return internalDbClassification("DB_CHECK_OR_NULL_CONSTRAINT", code);
    case "P2000":
    case "P2005":
    case "P2006":
    case "P2007":
    case "P2012":
    case "P2019":
    case "P2020":
    case "P2033":
      return internalDbClassification("DB_DATA_VALIDATION", code);
    case "P2034":
      return {
        category: "DB_TX_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "Operation conflicted with a concurrent update. Please retry.",
        expose: true,
        dbCode: code,
      };
    case "P2024":
      return internalDbClassification("DB_POOL_EXHAUSTED", code);
    case "P1008":
    case "P2028":
      return internalDbClassification("DB_TIMEOUT", code);
    case "P1000":
    case "P1001":
    case "P1002":
    case "P1003":
    case "P1010":
    case "P1011":
    case "P1017":
      return internalDbClassification("DB_UNAVAILABLE", code);
    case "P2010":
      if (nestedClassification) {
        return nestedClassification;
      }
      return internalDbClassification("DB_INTERNAL", code);
    default:
      if (code.startsWith("P1")) {
        return internalDbClassification("DB_UNAVAILABLE", code);
      }
      return internalDbClassification("DB_INTERNAL", code);
  }
}

function classifyDriverAdapterKind(
  kind: string
): DatabaseErrorClassification | null {
  switch (kind) {
    case "DatabaseNotReachable":
    case "ConnectionClosed":
    case "DatabaseDoesNotExist":
    case "DatabaseAccessDenied":
    case "AuthenticationFailed":
      return internalDbClassification("DB_UNAVAILABLE");
    case "SocketTimeout":
      return internalDbClassification("DB_TIMEOUT");
    case "TooManyConnections":
      return internalDbClassification("DB_POOL_EXHAUSTED");
    case "TransactionWriteConflict":
      return {
        category: "DB_TX_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "Operation conflicted with a concurrent update. Please retry.",
        expose: true,
      };
    case "UniqueConstraintViolation":
      return {
        category: "DB_UNIQUE_CONFLICT",
        statusCode: 409,
        appCode: "CONFLICT",
        clientMessage: "A record with that unique value already exists",
        expose: true,
      };
    case "ForeignKeyConstraintViolation":
      return {
        category: "DB_FOREIGN_KEY_CONSTRAINT",
        statusCode: 400,
        appCode: "BAD_REQUEST",
        clientMessage: "Referenced record does not exist",
        expose: true,
      };
    case "RestrictViolation":
    case "NullConstraintViolation":
      return internalDbClassification("DB_CHECK_OR_NULL_CONSTRAINT");
    case "LengthMismatch":
    case "ValueOutOfRange":
    case "InvalidInputValue":
      return internalDbClassification("DB_DATA_VALIDATION");
    case "TableDoesNotExist":
    case "ColumnNotFound":
    case "DatabaseAlreadyExists":
    case "UnsupportedNativeDataType":
    case "postgres":
      return internalDbClassification("DB_INTERNAL");
    default:
      return null;
  }
}

function classifyPgMessageHeuristic(
  message: string,
  hasDbWrapper: boolean
): DatabaseErrorClassification | null {
  const lower = message.toLowerCase();
  if (
    lower.includes("query read timeout") ||
    lower.includes("canceling statement due to statement timeout") ||
    lower.includes("statement timeout")
  ) {
    return internalDbClassification("DB_TIMEOUT");
  }

  if (
    lower.includes("timeout exceeded when trying to connect") ||
    lower.includes("remaining connection slots are reserved") ||
    lower.includes("sorry, too many clients already")
  ) {
    return internalDbClassification("DB_POOL_EXHAUSTED");
  }

  if (
    lower.includes("connection terminated due to connection timeout") ||
    lower.includes("connection terminated unexpectedly") ||
    lower.includes("cannot use a pool after calling end on the pool") ||
    (hasDbWrapper &&
      (lower.includes("econnrefused") ||
        lower.includes("connection refused") ||
        lower.includes("the server does not support ssl") ||
        lower.includes("terminating connection due to administrator command")))
  ) {
    return internalDbClassification("DB_UNAVAILABLE");
  }

  return null;
}

function safeReadProp(
  target: Record<string, unknown>,
  key: string
): unknown {
  try {
    return target[key];
  } catch {
    return undefined;
  }
}

function safeReadString(
  target: Record<string, unknown>,
  key: string
): string | null {
  const val = safeReadProp(target, key);
  return typeof val === "string" ? val : null;
}

function hasDatabaseDriverMarkers(candidate: Record<string, unknown>): boolean {
  const name = safeReadString(candidate, "name") ?? "";
  if (PRISMA_ERROR_NAMES.has(name) || name === "DatabaseError") {
    return true;
  }
  if (safeReadString(candidate, "clientVersion") !== null) {
    return true;
  }
  const kind = safeReadString(candidate, "kind");
  if (kind === "Postgres" || kind === "postgres") {
    return true;
  }
  if (
    safeReadString(candidate, "severity") !== null &&
    (safeReadString(candidate, "routine") !== null ||
      safeReadString(candidate, "schema") !== null ||
      safeReadString(candidate, "table") !== null ||
      safeReadString(candidate, "constraint") !== null)
  ) {
    return true;
  }
  return false;
}

function collectCandidateObjects(root: unknown): Record<string, unknown>[] {
  const collected: Record<string, unknown>[] = [];
  const seen = new WeakSet<object>();

  function visit(node: unknown, depth: number) {
    if (depth > 4 || typeof node !== "object" || node === null) {
      return;
    }
    if (seen.has(node)) {
      return;
    }
    seen.add(node);

    const rec = node as Record<string, unknown>;
    collected.push(rec);

    const metaVal = safeReadProp(rec, "meta");
    if (typeof metaVal === "object" && metaVal !== null) {
      const meta = metaVal as Record<string, unknown>;
      const adapterErr = safeReadProp(meta, "driverAdapterError");
      if (typeof adapterErr === "object" && adapterErr !== null) {
        visit(adapterErr, depth + 1);
      }
      visit(meta, depth + 1);
    }

    const causeVal = safeReadProp(rec, "cause");
    if (causeVal !== undefined) {
      visit(causeVal, depth + 1);
    }

    const errorsVal = safeReadProp(rec, "errors");
    if (Array.isArray(errorsVal)) {
      let sliced: unknown[];
      try {
        sliced = errorsVal.slice(0, 5);
      } catch {
        sliced = [];
      }
      for (const sub of sliced) {
        visit(sub, depth + 1);
      }
    }
  }

  visit(root, 0);
  return collected;
}

/**
 * Classifies recognized Prisma, `@prisma/adapter-pg`, and PostgreSQL (`pg`) errors into
 * stable server-side categories and safe client-facing error contracts.
 * Returns `null` for ordinary non-database errors or unreadable objects so unknown failures
 * are never misclassified and hostile getters/Proxies can never escape.
 */
export function classifyDatabaseError(
  err: unknown
): DatabaseErrorClassification | null {
  try {
    const candidates = collectCandidateObjects(err);
    if (candidates.length === 0) {
      return null;
    }

    const anyDbMarker = candidates.some(hasDatabaseDriverMarkers);
    const hasPrismaRawWrapper = candidates.some(
      (candidate) => safeReadString(candidate, "code") === "P2010"
    );
    const hasSqlStateEvidence = anyDbMarker || hasPrismaRawWrapper;

    // 1. Check for nested SQLSTATE codes first (only when driver/Prisma DB evidence exists)
    let sqlStateClassification: DatabaseErrorClassification | null = null;
    if (hasSqlStateEvidence) {
      for (const candidate of candidates) {
        const rawCode =
          safeReadString(candidate, "code") ??
          safeReadString(candidate, "originalCode");

        if (
          rawCode &&
          SQLSTATE_CODE_RE.test(rawCode) &&
          !PRISMA_CODE_RE.test(rawCode)
        ) {
          const matched = classifySqlStateCode(rawCode, true);
          if (matched) {
            sqlStateClassification = matched;
            break;
          }
        }
      }
    }

    // 2. Check Prisma known/initialization error codes (`P1xxx` / `P2xxx`)
    for (const candidate of candidates) {
      const rawCode = safeReadString(candidate, "code");
      if (rawCode && PRISMA_CODE_RE.test(rawCode)) {
        return classifyPrismaCode(rawCode, sqlStateClassification);
      }
    }

    if (sqlStateClassification) {
      return sqlStateClassification;
    }

    // 3. Check verified `@prisma/adapter-pg` `DriverAdapterError` payload `kind`s
    if (anyDbMarker) {
      for (const candidate of candidates) {
        const kind = safeReadString(candidate, "kind");
        if (kind !== null) {
          const byKind = classifyDriverAdapterKind(kind);
          if (byKind) {
            return byKind;
          }
        }
      }
    }

    // 4. Check `pg` / `pg-pool` message heuristics and Prisma/driver socket errors
    for (const candidate of candidates) {
      const msg = safeReadString(candidate, "message");
      if (msg !== null) {
        const byMessage = classifyPgMessageHeuristic(msg, anyDbMarker);
        if (byMessage) {
          return byMessage;
        }
      }

      const rawCode = safeReadString(candidate, "code");
      if (rawCode && anyDbMarker) {
        if (SOCKET_UNAVAILABLE_CODES.has(rawCode)) {
          return internalDbClassification("DB_UNAVAILABLE", rawCode);
        }
        if (rawCode === "ETIMEDOUT") {
          return internalDbClassification("DB_TIMEOUT", rawCode);
        }
      }
    }

    // 5. Fallback for Prisma initialization / panic / driver errors without a specific P-code or kind
    for (const candidate of candidates) {
      const name = safeReadString(candidate, "name") ?? "";
      if (name === "PrismaClientInitializationError") {
        return internalDbClassification("DB_UNAVAILABLE");
      }
      if (
        name === "PrismaClientRustPanicError" ||
        name === "PrismaClientUnknownRequestError" ||
        name === "DriverAdapterError"
      ) {
        return internalDbClassification("DB_INTERNAL");
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function normalizeError(err: unknown): AppError {
  try {
    if (err instanceof AppError) {
      return err;
    }
  } catch {
    // Hostile Proxy throwing in getPrototypeOf falls through to generic INTERNAL_ERROR.
  }

  try {
    if (err instanceof ZodError) {
      return new ValidationError(
        "Request validation failed",
        formatZodIssues(err)
      );
    }
  } catch {
    // Hostile Proxy throwing in getPrototypeOf falls through to generic INTERNAL_ERROR.
  }

  let redactedCause: unknown;
  try {
    redactedCause = redactOperationalData(err);
  } catch {
    redactedCause = "[Unreadable]";
  }

  let dbClassification: DatabaseErrorClassification | null = null;
  try {
    dbClassification = classifyDatabaseError(err);
  } catch {
    dbClassification = null;
  }

  if (dbClassification) {
    if (dbClassification.appCode === "CONFLICT") {
      return new ConflictError(dbClassification.clientMessage, {
        errorCategory: dbClassification.category,
        dbCode: dbClassification.dbCode,
        cause: redactedCause,
      });
    }
    if (dbClassification.appCode === "NOT_FOUND") {
      return new NotFoundError(dbClassification.clientMessage, {
        errorCategory: dbClassification.category,
        dbCode: dbClassification.dbCode,
        cause: redactedCause,
      });
    }
    if (dbClassification.appCode === "BAD_REQUEST") {
      return new BadRequestError(dbClassification.clientMessage, {
        errorCategory: dbClassification.category,
        dbCode: dbClassification.dbCode,
        cause: redactedCause,
      });
    }
    return new AppError({
      message: dbClassification.clientMessage,
      statusCode: dbClassification.statusCode,
      code: dbClassification.appCode,
      expose: dbClassification.expose,
      errorCategory: dbClassification.category,
      dbCode: dbClassification.dbCode,
      cause: redactedCause,
    });
  }

  return new AppError({
    message: "An unexpected internal error occurred",
    statusCode: 500,
    code: "INTERNAL_ERROR",
    expose: false,
    errorCategory: "INTERNAL",
    cause: redactedCause,
  });
}
