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

/**
 * Parses an <input type="datetime-local"> string as Asia/Kolkata (+05:30)
 * unless an explicit offset/Z is already present, returning an ISO timestamp.
 */
export function parseIstDatetimeLocalToIso(
  input: string | null | undefined
): string | undefined {
  if (!input) return undefined;
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  const hasExplicitZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  const normalized = hasExplicitZone
    ? trimmed
    : trimmed.length === 16
      ? `${trimmed}:00+05:30`
      : `${trimmed}+05:30`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid event date/time input");
  }
  return parsed.toISOString();
}
