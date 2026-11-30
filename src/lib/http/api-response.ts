import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { assertSameOriginRequest } from "@/lib/auth/csrf";
import { getEnv } from "@/lib/env";
import { BadRequestError, normalizeError, RateLimitError } from "@/lib/errors/app-error";
import { logger } from "@/lib/logging/logger";

export interface ApiSuccessBody<T> {
  ok: true;
  data: T;
  requestId: string;
}

export interface ApiErrorBody {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  requestId: string;
}

const DEFAULT_MAX_JSON_BYTES = 64 * 1024;
const VALID_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{8,64}$/;

export interface ApiRequestTelemetryOptions {
  method?: string;
  durationMs?: number;
}

export function getOrCreateRequestId(
  headersSource?: Pick<Headers, "get"> | null
): string {
  const incoming = headersSource?.get("x-request-id")?.trim();
  if (incoming && VALID_REQUEST_ID_RE.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

export function getRequestId(request: Request): string {
  return getOrCreateRequestId(request.headers);
}

/**
 * Normalizes a route label for operational telemetry, stripping any accidental
 * scheme/origin, query string (`?token=...`), or hash fragment (`#...`).
 */
export function sanitizeRouteLabel(routeLabel?: string): string {
  if (!routeLabel || !routeLabel.trim()) {
    return "UNKNOWN_ROUTE";
  }

  // Strip query/hash content and ASCII control characters BEFORE splitting tokens
  // so spaces inside query strings cannot leak fragments after the first space.
  const withoutQueryOrHash = routeLabel.split(/[?#]/)[0] ?? "";
  const cleaned = withoutQueryOrHash
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .trim();

  if (!cleaned) {
    return "UNKNOWN_ROUTE";
  }

  const parts = cleaned.split(/\s+/);
  const sanitizedParts = parts.map((part) => {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(part)) {
      try {
        const parsed = new URL(part);
        return parsed.pathname || "/";
      } catch {
        return "/";
      }
    }
    return part;
  });

  const joined = sanitizedParts.filter(Boolean).join(" ").slice(0, 160);
  return joined || "UNKNOWN_ROUTE";
}

export function getClientIp(request: Request): string | null {
  const env = getEnv();
  if (!env.TRUST_PROXY) {
    return null;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 45) {
    return realIp;
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // When behind a single trusted reverse proxy, the rightmost hop is added by the proxy.
    const parts = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const candidate = parts[parts.length - 1];
    if (candidate && candidate.length <= 45) {
      return candidate;
    }
  }
  return null;
}

export async function parseJsonBody(
  request: Request,
  options?: { allowEmpty?: boolean; maxBytes?: number }
): Promise<unknown> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_JSON_BYTES;
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new BadRequestError("Request JSON payload exceeds size limit");
    }
  }

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new BadRequestError("Request JSON payload exceeds size limit");
  }

  if (text.trim().length === 0) {
    if (options?.allowEmpty) {
      return {};
    }
    throw new BadRequestError("Request body must be valid JSON");
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BadRequestError("Malformed JSON in request body");
  }
}

export function okResponse<T>(
  data: T,
  requestId: string,
  status = 200
): NextResponse<ApiSuccessBody<T>> {
  return NextResponse.json(
    { ok: true, data, requestId },
    {
      status,
      headers: {
        "x-request-id": requestId,
        "cache-control": "no-store",
      },
    }
  );
}

export function handleApiError(
  err: unknown,
  requestId: string,
  routeLabel?: string,
  telemetry?: ApiRequestTelemetryOptions
): NextResponse<ApiErrorBody> {
  const normalized = normalizeError(err);
  const safeRoute = sanitizeRouteLabel(routeLabel);
  const safeMethod = telemetry?.method?.trim().toUpperCase();
  const safeDurationMs =
    telemetry?.durationMs !== undefined && Number.isFinite(telemetry.durationMs)
      ? Math.max(0, Math.round(telemetry.durationMs))
      : undefined;

  const baseTelemetry: Record<string, unknown> = {
    requestId,
    route: safeRoute,
    ...(safeMethod ? { method: safeMethod } : {}),
    statusCode: normalized.statusCode,
    ...(safeDurationMs !== undefined ? { durationMs: safeDurationMs } : {}),
    code: normalized.code,
    errorCategory: normalized.errorCategory,
    ...(normalized.dbCode ? { dbCode: normalized.dbCode } : {}),
  };

  try {
    if (normalized.statusCode >= 500) {
      logger.error("Unhandled API error", {
        ...baseTelemetry,
        cause: normalized.cause ?? normalized,
      });
    } else {
      logger.warn("Handled API client error", {
        ...baseTelemetry,
        message: normalized.message,
      });
    }
  } catch {
    // Telemetry failure must never break error-response serialization.
  }

  const headers: Record<string, string> = {
    "x-request-id": requestId,
    "cache-control": "no-store",
  };

  if (normalized instanceof RateLimitError) {
    headers["Retry-After"] = String(normalized.retryAfterSeconds);
  }

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: normalized.code,
        message: normalized.expose
          ? normalized.message
          : "An unexpected internal error occurred",
        ...(normalized.details ? { details: normalized.details } : {}),
      },
      requestId,
    },
    { status: normalized.statusCode, headers }
  );
}

export function withApiHandler<TContext = unknown>(
  routeLabel: string,
  handler: (
    request: Request,
    context: TContext & { requestId: string }
  ) => Promise<NextResponse>
) {
  return async (request: Request, context: TContext): Promise<NextResponse> => {
    const startedAt = Date.now();
    const requestId = getRequestId(request);
    const method = (request.method || "GET").toUpperCase();
    const safeRoute = sanitizeRouteLabel(routeLabel);

    let response: NextResponse;
    try {
      assertSameOriginRequest(request);
      response = await handler(request, { ...context, requestId });
    } catch (err) {
      const durationMs = Math.max(0, Date.now() - startedAt);
      return handleApiError(err, requestId, safeRoute, {
        method,
        durationMs,
      });
    }

    try {
      const durationMs = Math.max(0, Date.now() - startedAt);
      const completionTelemetry: Record<string, unknown> = {
        requestId,
        route: safeRoute,
        method,
        statusCode: response.status,
        durationMs,
      };

      if (response.status >= 500) {
        logger.warn(
          "API request completed with server error status",
          completionTelemetry
        );
      } else {
        logger.info("API request completed", completionTelemetry);
      }
    } catch {
      // Telemetry failure must never alter or replace a committed API response.
    }

    return response;
  };
}
