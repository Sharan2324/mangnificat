const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_DATETIME_LOCAL_FORMATTER = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Deterministic Asia/Kolkata datetime formatter avoiding SSR vs client locale
 * hydration mismatches.
 */
export function formatIstDateTime(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return `${IST_DATE_TIME_FORMATTER.format(date)} IST`;
}

/**
 * Deterministic YYYY-MM-DD formatter in Asia/Kolkata for festival dates.
 */
export function formatIstDate(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return IST_DATE_FORMATTER.format(date);
}

/**
 * Deterministic YYYY-MM-DDTHH:mm value in Asia/Kolkata for <input type="datetime-local">.
 */
export function formatIstDatetimeLocal(
  input: string | Date | null | undefined
): string {
  if (!input) return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return IST_DATETIME_LOCAL_FORMATTER.format(date).replace(" ", "T");
}

const IST_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IST_DATETIME_LOCAL_RE =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/;
const ISO_TIMESTAMP_WITH_OFFSET_RE =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?(?:Z|[+-]([01]\d|2[0-3]):([0-5]\d))$/i;

const DAY_MS = 86_400_000;

function isValidGregorianCalendarDate(
  year: number,
  month: number,
  day: number
): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  // Use setUTCFullYear rather than Date.UTC so years 0..99 are not mapped to 1900..1999.
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Validates that `value` is a real Gregorian calendar date in YYYY-MM-DD format
 * without silent calendar rollover (e.g., rejects 2026-02-29, 2026-02-31, 2026-04-31).
 */
export function isValidIstDateString(value: string): boolean {
  if (typeof value !== "string" || value !== value.trim()) {
    return false;
  }
  const match = IST_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  return isValidGregorianCalendarDate(
    Number(match[1]),
    Number(match[2]),
    Number(match[3])
  );
}

/**
 * Validates that `value` is a strict ISO-8601 timestamp with explicit timezone offset
 * (`Z` or `±HH:MM`) and a real Gregorian calendar date (no rollover).
 */
export function isValidIsoTimestampWithExplicitOffset(value: string): boolean {
  if (typeof value !== "string" || !value || value !== value.trim()) {
    return false;
  }
  const match = ISO_TIMESTAMP_WITH_OFFSET_RE.exec(value);
  if (!match) {
    return false;
  }
  if (
    !isValidGregorianCalendarDate(
      Number(match[1]),
      Number(match[2]),
      Number(match[3])
    )
  ) {
    return false;
  }
  return Number.isFinite(Date.parse(value));
}

/**
 * Returns the UTC Date representing 00:00:00.000 IST (+05:30) for `dateIst`.
 */
export function istDateStartUtc(dateIst: string): Date {
  if (!isValidIstDateString(dateIst)) {
    throw new RangeError("Invalid IST calendar date");
  }
  const start = new Date(`${dateIst}T00:00:00.000+05:30`);
  if (!Number.isFinite(start.getTime())) {
    throw new RangeError("Invalid IST calendar date");
  }
  return start;
}

/**
 * Returns the UTC Date representing 00:00:00.000 IST (+05:30) on the day after `dateIst`.
 * Asia/Kolkata has a fixed +05:30 offset with no DST, so next midnight is exact +86,400,000 ms.
 */
export function istNextDateStartUtc(dateIst: string): Date {
  return new Date(istDateStartUtc(dateIst).getTime() + DAY_MS);
}

/**
 * Evaluates half-open window containment `[startMs, endExclusiveMs)`.
 */
export function isWithinHalfOpenWindow(
  instantMs: number,
  startMs: number,
  endExclusiveMs: number
): boolean {
  return (
    Number.isFinite(instantMs) &&
    Number.isFinite(startMs) &&
    Number.isFinite(endExclusiveMs) &&
    instantMs >= startMs &&
    instantMs < endExclusiveMs
  );
}

/**
 * Parses an <input type="datetime-local"> string as Asia/Kolkata (+05:30)
 * unless an explicit offset/Z is already present, returning an ISO timestamp.
 * Rejects impossible calendar dates, invalid times, and malformed formats.
 */
export function parseIstDatetimeLocalToIso(
  input: string | null | undefined
): string | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;

  if (isValidIsoTimestampWithExplicitOffset(trimmed)) {
    return new Date(trimmed).toISOString();
  }

  const localMatch = IST_DATETIME_LOCAL_RE.exec(trimmed);
  if (!localMatch) {
    throw new Error("Invalid event date/time input");
  }

  if (
    !isValidGregorianCalendarDate(
      Number(localMatch[1]),
      Number(localMatch[2]),
      Number(localMatch[3])
    )
  ) {
    throw new Error("Invalid event date/time input");
  }

  const normalized = localMatch[6]
    ? `${trimmed}+05:30`
    : `${trimmed}:00+05:30`;
  const parsed = new Date(normalized);
  if (!Number.isFinite(parsed.getTime())) {
    throw new Error("Invalid event date/time input");
  }
  return parsed.toISOString();
}
