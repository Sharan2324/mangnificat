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

export function getRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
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
  routeLabel?: string
): NextResponse<ApiErrorBody> {
  const normalized = normalizeError(err);

  if (normalized.statusCode >= 500) {
    logger.error("Unhandled API error", {
      requestId,
      route: routeLabel,
      code: normalized.code,
      cause: normalized.cause ?? normalized,
    });
  } else {
    logger.warn("Handled API client error", {
      requestId,
      route: routeLabel,
      code: normalized.code,
      statusCode: normalized.statusCode,
      message: normalized.message,
    });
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
    const requestId = getRequestId(request);
    try {
      assertSameOriginRequest(request);
      return await handler(request, { ...context, requestId });
    } catch (err) {
      return handleApiError(err, requestId, routeLabel);
    }
  };
}
