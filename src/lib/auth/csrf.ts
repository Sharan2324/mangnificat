import { getEnv } from "@/lib/env";
import { ForbiddenError } from "@/lib/errors/app-error";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractOrigin(urlValue: string | null): string | null {
  if (!urlValue || urlValue === "null") return null;
  try {
    const parsed = new URL(urlValue);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins(request: Request): Set<string> {
  const env = getEnv();
  const appOriginUrl = new URL(env.APP_URL);
  const allowed = new Set<string>([appOriginUrl.origin]);

  // In non-production dev/test environments, allow matching localhost <-> 127.0.0.1 aliases on the same port
  // and direct Host header only when not trusting arbitrary forwarded headers.
  if (env.NODE_ENV !== "production") {
    if (appOriginUrl.hostname === "localhost") {
      allowed.add(
        `${appOriginUrl.protocol}//127.0.0.1${appOriginUrl.port ? `:${appOriginUrl.port}` : ""}`
      );
    } else if (appOriginUrl.hostname === "127.0.0.1") {
      allowed.add(
        `${appOriginUrl.protocol}//localhost${appOriginUrl.port ? `:${appOriginUrl.port}` : ""}`
      );
    }

    const host = request.headers.get("host");
    if (host && /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(host)) {
      const proto = appOriginUrl.protocol;
      allowed.add(`${proto}//${host}`);
      if (host.startsWith("127.0.0.1:")) {
        allowed.add(`${proto}//${host.replace("127.0.0.1:", "localhost:")}`);
      } else if (host.startsWith("localhost:")) {
        allowed.add(`${proto}//${host.replace("localhost:", "127.0.0.1:")}`);
      }
    }
  } else if (env.TRUST_PROXY) {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (
      forwardedHost &&
      forwardedHost === appOriginUrl.host &&
      (forwardedProto === "https" || forwardedProto === "http")
    ) {
      allowed.add(`${forwardedProto}://${forwardedHost}`);
    }
  }

  return allowed;
}

export function assertSameOriginRequest(request: Request): void {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") {
    throw new ForbiddenError("Cross-site request blocked by Fetch Metadata policy");
  }

  const allowedOrigins = getAllowedOrigins(request);

  const originHeader = request.headers.get("origin");
  if (originHeader !== null) {
    const parsedOrigin = extractOrigin(originHeader);
    if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
      throw new ForbiddenError("Cross-origin request blocked by CSRF policy");
    }
    return;
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader !== null) {
    const parsedReferer = extractOrigin(refererHeader);
    if (!parsedReferer || !allowedOrigins.has(parsedReferer)) {
      throw new ForbiddenError("Cross-origin referer blocked by CSRF policy");
    }
    return;
  }

  // When both Origin and Referer are omitted (e.g. non-browser API client or stripped headers),
  // reject HTML-form-capable requests (url-encoded, multipart, text/plain, or missing content-type)
  // unless an explicit non-simple fetch header is present.
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  const isJson = contentType.includes("application/json");
  if (!isJson && !request.headers.get("x-requested-with")) {
    throw new ForbiddenError("Missing origin verification for mutating request");
  }
}
