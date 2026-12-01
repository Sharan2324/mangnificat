import {
  formatIstDate,
  formatIstDateTime,
  isValidIsoTimestampWithExplicitOffset,
  isValidIstDateString,
  istDateStartUtc,
  istNextDateStartUtc,
} from "@/lib/format/date";

export const FESTIVAL_TIMEZONE = "Asia/Kolkata";
export const FESTIVAL_START_DATE = "2026-12-01";
export const FESTIVAL_END_DATE = "2026-12-12";
export const FESTIVAL_TOTAL_DAYS = 12;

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
  return isValidIstDateString(dateStr);
}

export function parseAuthoritativeIstTimestamp(
  input: string | null | undefined
): number | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || !isValidIsoTimestampWithExplicitOffset(trimmed)) {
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

  const start = istDateStartUtc(startDateIst);
  const end = istDateStartUtc(endDateIst);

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
    : istDateStartUtc(config.startDate).getTime();
  const endExclusiveMs = istNextDateStartUtc(config.endDate).getTime();

  if (
    !Number.isFinite(openingMs) ||
    !Number.isFinite(endExclusiveMs) ||
    endExclusiveMs <= openingMs
  ) {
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
  } else if (nowMs < endExclusiveMs) {
    phase = "LIVE";
    targetIso = new Date(endExclusiveMs).toISOString();
  } else {
    phase = "ENDED";
    targetIso = new Date(endExclusiveMs).toISOString();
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

/**
 * Reconstructs the authoritative `FestivalCountdownConfig` from a serialized
 * `CountdownSnapshot` for consistent client-side projections.
 */
export function resolveCountdownConfigFromSnapshot(
  snapshot: CountdownSnapshot
): FestivalCountdownConfig {
  const validDates =
    isValidIstDateString(snapshot.startDateIst) &&
    isValidIstDateString(snapshot.endDateIst) &&
    snapshot.endDateIst >= snapshot.startDateIst;

  if (
    snapshot.configStatus === "INVALID" ||
    snapshot.configStatus === "MISSING" ||
    snapshot.phase === "UNAVAILABLE" ||
    !validDates
  ) {
    return invalidFestivalConfig(
      "Unavailable schedule configuration",
      snapshot.configStatus === "MISSING" ? "MISSING" : "INVALID",
      snapshot.startDateIst,
      snapshot.endDateIst
    );
  }

  const parsedOpeningMs =
    snapshot.openingTimeConfigured && snapshot.openingAtIso
      ? parseAuthoritativeIstTimestamp(snapshot.openingAtIso)
      : null;

  if (snapshot.openingTimeConfigured && parsedOpeningMs === null) {
    return invalidFestivalConfig(
      "Unavailable schedule configuration",
      "INVALID",
      snapshot.startDateIst,
      snapshot.endDateIst
    );
  }

  return {
    startDate: snapshot.startDateIst,
    endDate: snapshot.endDateIst,
    openingAtIso:
      parsedOpeningMs !== null ? new Date(parsedOpeningMs).toISOString() : null,
    openingTimeConfigured: parsedOpeningMs !== null,
    isValid: true,
    configStatus: snapshot.configStatus,
    timezone: FESTIVAL_TIMEZONE,
    liveHeadline: snapshot.liveHeadline,
    validationError: null,
  };
}

/**
 * Returns the next exact UTC instant (epoch ms) at which a `BEFORE` or `LIVE`
 * snapshot transitions phase or IST festival day, or `null` for `ENDED`/`UNAVAILABLE`.
 */
export function getNextCountdownBoundaryMs(
  snapshot: CountdownSnapshot
): number | null {
  if (snapshot.phase === "UNAVAILABLE" || snapshot.phase === "ENDED") {
    return null;
  }

  if (snapshot.phase === "BEFORE") {
    if (snapshot.openingAtIso) {
      const openingMs = Date.parse(snapshot.openingAtIso);
      return Number.isFinite(openingMs) ? openingMs : null;
    }
    if (!isValidIstDateString(snapshot.startDateIst)) {
      return null;
    }
    return istDateStartUtc(snapshot.startDateIst).getTime();
  }

  // phase === "LIVE": next transition is either next IST midnight or festival end.
  const endExclusiveMs = isValidIstDateString(snapshot.endDateIst)
    ? istNextDateStartUtc(snapshot.endDateIst).getTime()
    : null;
  const nextDayMs = isValidIstDateString(snapshot.currentIstDate)
    ? istNextDateStartUtc(snapshot.currentIstDate).getTime()
    : null;

  if (nextDayMs !== null && endExclusiveMs !== null) {
    return Math.min(nextDayMs, endExclusiveMs);
  }
  return endExclusiveMs ?? nextDayMs;
}

// ─────────────────────────────────────────────────────────────────────────────
// FINAL-DAY COUNTDOWN  (Phase 1 — Christmas Tree feature)
// Dec 12, 2026 is the single-day grand finale of Magnificat 2026.
// This is a SEPARATE state machine from the Dec 1 opening-day countdown above.
// Do NOT merge or conflate the two systems.
// ─────────────────────────────────────────────────────────────────────────────

export const FINAL_DAY_DATE_IST = "2026-12-12" as const;

/** Provisional time shown when no explicit admin override is set.
 *  Matches the event poster: "11:00 AM onwards". */
export const PROVISIONAL_FINAL_DAY_TIME_IST = "11:00" as const;
export const PROVISIONAL_FINAL_DAY_AT_ISO =
  "2026-12-12T11:00:00.000+05:30" as const;

/** Dec 12 00:00:00 IST — start of the final-day window (inclusive) */
export const FINAL_DAY_WINDOW_START_ISO =
  "2026-12-12T00:00:00.000+05:30" as const;

/** Dec 13 00:00:00 IST — end boundary (exclusive, i.e. the last moment of Dec 12) */
export const FINAL_DAY_WINDOW_END_ISO =
  "2026-12-13T00:00:00.000+05:30" as const;

export type FinalDayPhase =
  | "BEFORE_FINAL_DAY"
  | "FINAL_DAY_COUNTDOWN"
  | "FINAL_DAY_LIVE"
  | "ENDED"
  | "UNAVAILABLE";

export type FinalDayConfigStatus =
  | "CONFIRMED"
  | "PROVISIONAL"
  | "INVALID"
  | "MISSING";

export interface FinalDayCountdownConfig {
  /** Explicit ISO timestamp from DB or env, or null if provisional. */
  finalDayAtIso: string | null;
  /** Human-readable time portion for display (e.g. "11:00"), provisional only. */
  finalDayTimeIst: string | null;
  /** true when no explicit override is set and the provisional default is used. */
  isProvisional: boolean;
  /** The timestamp that will actually be used for phase boundary calculations. */
  resolvedTargetIso: string;
  configStatus: FinalDayConfigStatus;
}

export interface FinalDayCountdownSnapshot {
  phase: FinalDayPhase;
  /** ISO string of the configured final-day start time, or null for UNAVAILABLE. */
  targetIso: string | null;
  /** true when the provisional default (11:00 IST) is active, not an admin override. */
  isFinalDayProvisional: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  serverNowMs: number;
  /** Always "2026-12-12" — the fixed date of the grand finale. */
  finalDayDateIst: typeof FINAL_DAY_DATE_IST;
  configStatus: FinalDayConfigStatus;
}

/**
 * Resolves the authoritative final-day config from DB setting JSON or env override.
 *
 * Priority:
 *   1. `dbSettingValue.finalDayAtIso`  — explicit ISO with offset from PlatformSetting
 *   2. `envFinalDayAtIso`              — MAGNIFICATE_FINAL_DAY_AT env variable
 *   3. PROVISIONAL_FINAL_DAY_AT_ISO    — poster default: 2026-12-12T11:00:00+05:30
 *
 * Validation rules:
 *   - Must be a valid ISO string with explicit tz offset.
 *   - Must fall within [FINAL_DAY_WINDOW_START_ISO, FINAL_DAY_WINDOW_END_ISO).
 *   - If explicit but invalid → configStatus: "INVALID" → callers render UNAVAILABLE.
 */
export function resolveFinalDayConfig(options?: {
  dbSettingValue?: unknown;
  envFinalDayAtIso?: string | null;
}): FinalDayCountdownConfig {
  const windowStartMs = Date.parse(FINAL_DAY_WINDOW_START_ISO);
  const windowEndMs = Date.parse(FINAL_DAY_WINDOW_END_ISO);

  function provisional(): FinalDayCountdownConfig {
    return {
      finalDayAtIso: null,
      finalDayTimeIst: PROVISIONAL_FINAL_DAY_TIME_IST,
      isProvisional: true,
      resolvedTargetIso: PROVISIONAL_FINAL_DAY_AT_ISO,
      configStatus: "PROVISIONAL",
    };
  }

  function invalid(): FinalDayCountdownConfig {
    return {
      finalDayAtIso: null,
      finalDayTimeIst: null,
      isProvisional: false,
      resolvedTargetIso: PROVISIONAL_FINAL_DAY_AT_ISO, // safe fallback for callers
      configStatus: "INVALID",
    };
  }

  function validateAndResolve(
    raw: string
  ): FinalDayCountdownConfig | null {
    const trimmed = raw.trim();
    if (!trimmed) return null; // treat empty as "not set"
    const ms = parseAuthoritativeIstTimestamp(trimmed);
    if (ms === null) return invalid();
    if (ms < windowStartMs || ms >= windowEndMs) {
      return invalid();
    }
    const resolvedIso = new Date(ms).toISOString();
    return {
      finalDayAtIso: resolvedIso,
      finalDayTimeIst: null,
      isProvisional: false,
      resolvedTargetIso: resolvedIso,
      configStatus: "CONFIRMED",
    };
  }

  // 1. Try DB setting JSON: { finalDayAtIso?: "...", finalDayTimeIst?: "HH:mm[:ss]" }
  const rawDb = options?.dbSettingValue;
  if (rawDb !== undefined && rawDb !== null) {
    if (typeof rawDb !== "object" || Array.isArray(rawDb)) {
      return invalid();
    }
    const val = rawDb as Record<string, unknown>;
    if (val.finalDayAtIso !== undefined && val.finalDayAtIso !== null) {
      if (typeof val.finalDayAtIso !== "string") {
        return invalid();
      }
      const result = validateAndResolve(val.finalDayAtIso);
      if (result !== null) return result;
      // empty string in DB → fall through to finalDayTimeIst / env
    }
    if (val.finalDayTimeIst !== undefined && val.finalDayTimeIst !== null) {
      if (typeof val.finalDayTimeIst !== "string") {
        return invalid();
      }
      const timeStr = val.finalDayTimeIst.trim();
      if (timeStr !== "") {
        if (!TIME_OF_DAY_RE.test(timeStr)) {
          return invalid();
        }
        const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
        const result = validateAndResolve(
          `${FINAL_DAY_DATE_IST}T${normalizedTime}+05:30`
        );
        if (result !== null) return result;
      }
    }
  }

  // 2. Try env variable
  const envRaw = options?.envFinalDayAtIso?.trim();
  if (envRaw) {
    const result = validateAndResolve(envRaw);
    if (result !== null) return result;
    // non-empty but invalid → hard INVALID (do not silently fall through to provisional)
    return invalid();
  }

  // 3. Provisional default
  return provisional();
}

/**
 * Computes a point-in-time snapshot for the final-day countdown.
 *
 * Owner-approved exact boundary semantics (all boundaries in Asia/Kolkata):
 *   BEFORE_FINAL_DAY   : now < 2026-12-12 00:00:00 IST
 *   FINAL_DAY_COUNTDOWN: 2026-12-12 00:00:00 IST ≤ now < finalDayStartTime
 *   FINAL_DAY_LIVE     : finalDayStartTime ≤ now < 2026-12-13 00:00:00 IST
 *   ENDED              : now ≥ 2026-12-13 00:00:00 IST
 *   UNAVAILABLE        : config.configStatus === "INVALID" or config corrupt
 */
export function getFinalDayCountdownSnapshot(
  now: Date,
  config: FinalDayCountdownConfig
): FinalDayCountdownSnapshot {
  const nowMs = now.getTime();

  const baseResult = {
    finalDayDateIst: FINAL_DAY_DATE_IST,
    serverNowMs: nowMs,
    isFinalDayProvisional: config.isProvisional,
    configStatus: config.configStatus,
  } as const;

  // Invalid config → UNAVAILABLE
  if (config.configStatus === "INVALID") {
    return {
      ...baseResult,
      phase: "UNAVAILABLE",
      targetIso: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const windowStartMs = Date.parse(FINAL_DAY_WINDOW_START_ISO); // Dec 12 00:00:00 IST
  const windowEndMs = Date.parse(FINAL_DAY_WINDOW_END_ISO); // Dec 13 00:00:00 IST
  const finalDayTargetMs = Date.parse(config.resolvedTargetIso);

  if (
    !Number.isFinite(nowMs) ||
    !Number.isFinite(windowStartMs) ||
    !Number.isFinite(windowEndMs) ||
    !Number.isFinite(finalDayTargetMs)
  ) {
    return {
      ...baseResult,
      phase: "UNAVAILABLE",
      targetIso: null,
      configStatus: "INVALID",
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const targetIso = config.finalDayAtIso ?? config.resolvedTargetIso;

  // BEFORE_FINAL_DAY: before Dec 12 00:00:00 IST
  if (nowMs < windowStartMs) {
    const breakdown = calculateRemainingBreakdown(windowStartMs - nowMs);
    return {
      ...baseResult,
      phase: "BEFORE_FINAL_DAY",
      targetIso,
      days: breakdown.days,
      hours: breakdown.hours,
      minutes: breakdown.minutes,
      seconds: breakdown.seconds,
    };
  }

  // ENDED: at or after Dec 13 00:00:00 IST
  if (nowMs >= windowEndMs) {
    return {
      ...baseResult,
      phase: "ENDED",
      targetIso,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  // Within Dec 12 IST window
  if (nowMs < finalDayTargetMs) {
    // FINAL_DAY_COUNTDOWN: Dec 12 00:00:00 IST ≤ now < configured start time
    const breakdown = calculateRemainingBreakdown(finalDayTargetMs - nowMs);
    return {
      ...baseResult,
      phase: "FINAL_DAY_COUNTDOWN",
      targetIso,
      days: breakdown.days,
      hours: breakdown.hours,
      minutes: breakdown.minutes,
      seconds: breakdown.seconds,
    };
  }

  // FINAL_DAY_LIVE: configured start time ≤ now < Dec 13 00:00:00 IST
  return {
    ...baseResult,
    phase: "FINAL_DAY_LIVE",
    targetIso,
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  };
}
