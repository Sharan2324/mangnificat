/**
 * Sanitizes an internal post-authentication redirect path.
 * Rejects protocol-relative URLs, backslashes (`/\evil.com`), control chars,
 * encoded slash/backslash prefixes, and any cross-origin normalization.
 */
export function sanitizeInternalRedirectPath(
  raw?: string | null
): string | undefined {
  if (!raw || typeof raw !== "string") return undefined;

  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.length > 2048) {
    return undefined;
  }

  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\\\x00-\x1f\x7f]/.test(trimmed) ||
    /^\/+(?:%2f|%5c)/i.test(trimmed)
  ) {
    return undefined;
  }

  try {
    const parsed = new URL(trimmed, "https://magnificate.invalid");
    if (parsed.origin !== "https://magnificate.invalid") {
      return undefined;
    }
    if (
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//") ||
      /^\/+(?:%2f|%5c)/i.test(parsed.pathname)
    ) {
      return undefined;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return undefined;
  }
}
