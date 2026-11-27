import { formatIstDate, formatIstDateTime } from "@/lib/format/date";

export const FESTIVAL_TIMEZONE = "Asia/Kolkata";
export const FESTIVAL_START_DATE = "2026-12-01";
export const FESTIVAL_END_DATE = "2026-12-12";
export const FESTIVAL_TOTAL_DAYS = 12;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXPLICIT_TIMEZONE_ISO_RE = /(?:Z|[+-]\d{2}:\d{2})$/i;
const TIME_OF_DAY_RE = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

export interface FestivalDayInfo {
  dayNumber: number;
  dateIst: string;
  shortLabel: string;
  releaseAtIso: string;
  isReleased: boolean;
  isToday: boolean;
  isArchive: boolean;
}

export type CountdownPhase = "BEFORE" | "LIVE" | "ENDED" | "UNAVAILABLE";
export type CountdownConfigStatus =
  | "CONFIRMED"
  | "PERIOD_START"
  | "INVALID"
  | "MISSING";

export interface FestivalCountdownConfig {
  startDate: string;
  endDate: string;
  openingAtIso: string | null;
  openingTimeConfigured: boolean;
  isValid: boolean;
  configStatus: CountdownConfigStatus;
  timezone: typeof FESTIVAL_TIMEZONE;
  liveHeadline: string | null;
  validationError: string | null;
}

export interface CountdownSnapshot {
  phase: CountdownPhase;
  configStatus: CountdownConfigStatus;
  targetIso: string | null;
  openingAtIso: string | null;
  openingLabelIst: string | null;
  openingTimeConfigured: boolean;
  liveHeadline: string | null;
  serverNowMs: number;
  currentIstDate: string;
  activeDayNumber: number | null;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  startDateIst: string;
  endDateIst: string;
}

const SHORT_MONTH_DAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: FESTIVAL_TIMEZONE,
  month: "short",
  day: "numeric",
});

export function isValidIstCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const noonUtc = new Date(`${dateStr}T12:00:00.000+05:30`);
  if (Number.isNaN(noonUtc.getTime())) return false;
  return formatIstDate(noonUtc) === dateStr;
}

export function parseAuthoritativeIstTimestamp(
  input: string | null | undefined
): number | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!EXPLICIT_TIMEZONE_ISO_RE.test(trimmed)) {
    return null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

function invalidFestivalConfig(
  reason: string,
  configStatus: "INVALID" | "MISSING" = "INVALID",
  startDate = FESTIVAL_START_DATE,
  endDate = FESTIVAL_END_DATE
): FestivalCountdownConfig {
  return {
    startDate,
    endDate,
    openingAtIso: null,
    openingTimeConfigured: false,
    isValid: false,
    configStatus,
    timezone: FESTIVAL_TIMEZONE,
    liveHeadline: null,
    validationError: reason,
  };
}

/**
 * Resolves the single authoritative Magnificat 2026 opening & period config.
 * Never fabricates an opening hour: uses explicit `openingAtIso` when configured,
 * falls back cleanly to the configured Day-1 IST midnight boundary when only dates
 * are set, and surfaces structured `INVALID`/`MISSING` status for malformed overrides.
 */
export function resolveAuthoritativeFestivalConfig(options?: {
  dbSettingValue?: unknown;
  hasDbSettingRow?: boolean;
  envOpeningAtIso?: string | null;
  requireExplicitConfig?: boolean;
}): FestivalCountdownConfig {
  const hasRow = Boolean(options?.hasDbSettingRow);
  const rawDb = options?.dbSettingValue;
  const envOpening = options?.envOpeningAtIso?.trim() || null;

  if (options?.requireExplicitConfig && !hasRow && !envOpening) {
    return invalidFestivalConfig(
      "Missing authoritative festival date configuration",
      "MISSING"
    );
  }

  let startDate = FESTIVAL_START_DATE;
  let endDate = FESTIVAL_END_DATE;
  let dbOpeningIso: string | null = null;
  let liveHeadline: string | null = null;

  if (hasRow) {
    if (!rawDb || typeof rawDb !== "object" || Array.isArray(rawDb)) {
      return invalidFestivalConfig("Malformed event.festival_dates setting payload");
    }
    const val = rawDb as Record<string, unknown>;

    if (
      typeof val.timezone === "string" &&
      val.timezone.trim() !== "" &&
      val.timezone.trim() !== FESTIVAL_TIMEZONE
    ) {
      return invalidFestivalConfig("Unsupported timezone override");
    }

    if (
      typeof val.startDate !== "string" ||
      typeof val.endDate !== "string" ||
      !isValidIstCalendarDate(val.startDate) ||
      !isValidIstCalendarDate(val.endDate) ||
      val.endDate < val.startDate
    ) {
      return invalidFestivalConfig("Invalid startDate or endDate range");
    }

    startDate = val.startDate;
    endDate = val.endDate;

    if (typeof val.liveHeadline === "string" && val.liveHeadline.trim()) {
      liveHeadline = val.liveHeadline.trim().slice(0, 140);
    }

    if (val.openingAtIso !== undefined && val.openingAtIso !== null) {
      if (typeof val.openingAtIso !== "string") {
        return invalidFestivalConfig("openingAtIso must be an ISO string with offset");
      }
      if (val.openingAtIso.trim() !== "") {
        const parsedMs = parseAuthoritativeIstTimestamp(val.openingAtIso);
        if (parsedMs === null) {
          return invalidFestivalConfig(
            "openingAtIso must include a valid timestamp and explicit timezone offset"
          );
        }
        dbOpeningIso = new Date(parsedMs).toISOString();
      }
    } else if (
      typeof val.openingTimeIst === "string" &&
      val.openingTimeIst.trim() !== ""
    ) {
      const timeStr = val.openingTimeIst.trim();
      if (!TIME_OF_DAY_RE.test(timeStr)) {
        return invalidFestivalConfig("Invalid openingTimeIst format");
      }
      const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
      const parsedMs = parseAuthoritativeIstTimestamp(
        `${startDate}T${normalizedTime}+05:30`
      );
      if (parsedMs === null) {
        return invalidFestivalConfig("Invalid combined IST opening timestamp");
      }
      dbOpeningIso = new Date(parsedMs).toISOString();
    }
  }

  let effectiveOpeningIso = dbOpeningIso;
  if (!effectiveOpeningIso && envOpening) {
    const parsedEnvMs = parseAuthoritativeIstTimestamp(envOpening);
    if (parsedEnvMs === null) {
      return invalidFestivalConfig(
        "MAGNIFICATE_OPENING_AT must be a valid ISO timestamp with timezone offset",
        "INVALID",
        startDate,
        endDate
      );
    }
    effectiveOpeningIso = new Date(parsedEnvMs).toISOString();
  }

  return {
    startDate,
    endDate,
    openingAtIso: effectiveOpeningIso,
    openingTimeConfigured: Boolean(effectiveOpeningIso),
    isValid: true,
    configStatus: effectiveOpeningIso ? "CONFIRMED" : "PERIOD_START",
    timezone: FESTIVAL_TIMEZONE,
    liveHeadline,
    validationError: null,
  };
}

export function buildFestivalDayDates(
  startDateIst = FESTIVAL_START_DATE,
  endDateIst = FESTIVAL_END_DATE
): string[] {
  if (
    !isValidIstCalendarDate(startDateIst) ||
    !isValidIstCalendarDate(endDateIst) ||
    endDateIst < startDateIst
  ) {
    return buildFestivalDayDates(FESTIVAL_START_DATE, FESTIVAL_END_DATE);
  }

  const start = new Date(`${startDateIst}T00:00:00.000+05:30`);
  const end = new Date(`${endDateIst}T00:00:00.000+05:30`);

  const dates: string[] = [];
  const cursor = new Date(start.getTime());
  for (let i = 0; i < 31 && cursor <= end; i += 1) {
    dates.push(formatIstDate(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function isFestivalDateUnlocked(
  targetDateIst: string,
  now = new Date()
): boolean {
  const currentIst = formatIstDate(now);
  return Boolean(currentIst) && currentIst >= targetDateIst;
}

export function getFestivalDays(
  now = new Date(),
  startDateIst = FESTIVAL_START_DATE,
  endDateIst = FESTIVAL_END_DATE
): FestivalDayInfo[] {
  const currentIst = formatIstDate(now);
  const dates = buildFestivalDayDates(startDateIst, endDateIst);

  return dates.map((dateIst, idx) => {
    const releaseAtIso = `${dateIst}T00:00:00+05:30`;
    const isReleased = currentIst >= dateIst;
    const isToday = currentIst === dateIst;
    const isArchive = currentIst > dateIst;
    return {
      dayNumber: idx + 1,
      dateIst,
      shortLabel: SHORT_MONTH_DAY_FORMATTER.format(new Date(releaseAtIso)),
      releaseAtIso,
      isReleased,
      isToday,
      isArchive,
    };
  });
}

export function calculateRemainingBreakdown(remainingMs: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const clampedMs = Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : 0;
  const totalSeconds = Math.floor(clampedMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

export function getCountdownSnapshot(
  now = new Date(),
  configOrStartDate: string | FestivalCountdownConfig = FESTIVAL_START_DATE,
  endDateIst = FESTIVAL_END_DATE
): CountdownSnapshot {
  const config: FestivalCountdownConfig =
    typeof configOrStartDate === "string"
      ? isValidIstCalendarDate(configOrStartDate) &&
        isValidIstCalendarDate(endDateIst) &&
        endDateIst >= configOrStartDate
        ? {
            startDate: configOrStartDate,
            endDate: endDateIst,
            openingAtIso: null,
            openingTimeConfigured: false,
            isValid: true,
            configStatus: "PERIOD_START",
            timezone: FESTIVAL_TIMEZONE,
            liveHeadline: null,
            validationError: null,
          }
        : invalidFestivalConfig("Invalid date parameters")
      : configOrStartDate;

  const nowMs = now.getTime();
  const currentIstDate = formatIstDate(now);

  if (!Number.isFinite(nowMs) || !config.isValid) {
    return {
      phase: "UNAVAILABLE",
      configStatus: config.isValid ? "INVALID" : config.configStatus,
      targetIso: null,
      openingAtIso: null,
      openingLabelIst: null,
      openingTimeConfigured: false,
      liveHeadline: config.liveHeadline,
      serverNowMs: Number.isFinite(nowMs) ? nowMs : Date.now(),
      currentIstDate: currentIstDate || "",
      activeDayNumber: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      startDateIst: config.startDate,
      endDateIst: config.endDate,
    };
  }

  const openingMs = config.openingAtIso
    ? Date.parse(config.openingAtIso)
    : Date.parse(`${config.startDate}T00:00:00.000+05:30`);
  const endMs = Date.parse(`${config.endDate}T23:59:59.999+05:30`);

  if (!Number.isFinite(openingMs) || !Number.isFinite(endMs) || endMs < openingMs) {
    return {
      phase: "UNAVAILABLE",
      configStatus: "INVALID",
      targetIso: null,
      openingAtIso: null,
      openingLabelIst: null,
      openingTimeConfigured: false,
      liveHeadline: config.liveHeadline,
      serverNowMs: nowMs,
      currentIstDate,
      activeDayNumber: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      startDateIst: config.startDate,
      endDateIst: config.endDate,
    };
  }

  const dates = buildFestivalDayDates(config.startDate, config.endDate);
  const dayIdx = dates.indexOf(currentIstDate);
  const activeDayNumber = dayIdx >= 0 ? dayIdx + 1 : null;

  let phase: CountdownPhase = "BEFORE";
  let targetIso: string = new Date(openingMs).toISOString();
  let days = 0;
  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (nowMs < openingMs) {
    phase = "BEFORE";
    const breakdown = calculateRemainingBreakdown(openingMs - nowMs);
    days = breakdown.days;
    hours = breakdown.hours;
    minutes = breakdown.minutes;
    seconds = breakdown.seconds;
  } else if (nowMs <= endMs) {
    phase = "LIVE";
    targetIso = new Date(endMs).toISOString();
  } else {
    phase = "ENDED";
    targetIso = new Date(endMs).toISOString();
  }

  return {
    phase,
    configStatus: config.configStatus,
    targetIso,
    openingAtIso: new Date(openingMs).toISOString(),
    openingLabelIst: formatIstDateTime(new Date(openingMs)),
    openingTimeConfigured: config.openingTimeConfigured,
    liveHeadline: config.liveHeadline,
    serverNowMs: nowMs,
    currentIstDate,
    activeDayNumber,
    days,
    hours,
    minutes,
    seconds,
    startDateIst: config.startDate,
    endDateIst: config.endDate,
  };
}
