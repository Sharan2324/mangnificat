import { ZodError } from "zod";

export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: AppErrorCode;
  public readonly details?: Record<string, string[]>;
  public readonly expose: boolean;

  constructor(options: {
    message: string;
    statusCode: number;
    code: AppErrorCode;
    details?: Record<string, string[]>;
    expose?: boolean;
    cause?: unknown;
  }) {
    super(options.message, { cause: options.cause });
    this.name = "AppError";
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.expose = options.expose ?? options.statusCode < 500;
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
    });
    this.name = "ValidationError";
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request") {
    super({
      message,
      statusCode: 400,
      code: "BAD_REQUEST",
      expose: true,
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
    });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found") {
    super({
      message,
      statusCode: 404,
      code: "NOT_FOUND",
      expose: true,
    });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists or conflicts with current state") {
    super({
      message,
      statusCode: 409,
      code: "CONFLICT",
      expose: true,
    });
    this.name = "ConflictError";
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message = "Too many requests. Please try again later.") {
    super({
      message,
      statusCode: 429,
      code: "RATE_LIMITED",
      expose: true,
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
    details[key].push(issue.message);
  }
  return details;
}

function isPrismaKnownError(
  err: unknown
): err is { code: string; meta?: Record<string, unknown> } {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string" &&
    (err as { code: string }).code.startsWith("P")
  );
}

export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }

  if (err instanceof ZodError) {
    return new ValidationError("Request validation failed", formatZodIssues(err));
  }

  if (isPrismaKnownError(err)) {
    if (err.code === "P2002") {
      return new ConflictError("A record with that unique value already exists");
    }
    if (err.code === "P2025") {
      return new NotFoundError("Requested record was not found");
    }
    if (err.code === "P2003") {
      return new BadRequestError("Referenced record does not exist");
    }
  }

  return new AppError({
    message: "An unexpected internal error occurred",
    statusCode: 500,
    code: "INTERNAL_ERROR",
    expose: false,
    cause: err,
  });
}
