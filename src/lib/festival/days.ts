import { formatIstDate } from "@/lib/format/date";

export const FESTIVAL_START_DATE = "2026-12-01";
export const FESTIVAL_END_DATE = "2026-12-12";
export const FESTIVAL_TOTAL_DAYS = 12;

export interface FestivalDayInfo {
  dayNumber: number;
  dateIst: string;
  shortLabel: string;
  releaseAtIso: string;
  isReleased: boolean;
  isToday: boolean;
  isArchive: boolean;
}

export interface CountdownSnapshot {
  phase: "BEFORE" | "LIVE" | "ENDED";
  targetIso: string;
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
  timeZone: "Asia/Kolkata",
  month: "short",
  day: "numeric",
});

export function buildFestivalDayDates(
  startDateIst = FESTIVAL_START_DATE,
  endDateIst = FESTIVAL_END_DATE
): string[] {
  const start = new Date(`${startDateIst}T00:00:00.000+05:30`);
  const end = new Date(`${endDateIst}T00:00:00.000+05:30`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end < start
  ) {
    return buildFestivalDayDates(FESTIVAL_START_DATE, FESTIVAL_END_DATE);
  }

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

export function getCountdownSnapshot(
  now = new Date(),
  startDateIst = FESTIVAL_START_DATE,
  endDateIst = FESTIVAL_END_DATE
): CountdownSnapshot {
  const startMs = new Date(`${startDateIst}T00:00:00.000+05:30`).getTime();
  const endMs = new Date(`${endDateIst}T23:59:59.999+05:30`).getTime();
  const nowMs = now.getTime();
  const currentIstDate = formatIstDate(now);

  const dates = buildFestivalDayDates(startDateIst, endDateIst);
  const dayIdx = dates.indexOf(currentIstDate);
  const activeDayNumber = dayIdx >= 0 ? dayIdx + 1 : null;

  let phase: CountdownSnapshot["phase"] = "BEFORE";
  let targetMs = startMs;
  if (nowMs >= startMs && nowMs <= endMs) {
    phase = "LIVE";
    targetMs = endMs;
  } else if (nowMs > endMs) {
    phase = "ENDED";
    targetMs = endMs;
  }

  const remainingMs = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    phase,
    targetIso: new Date(targetMs).toISOString(),
    currentIstDate,
    activeDayNumber,
    days,
    hours,
    minutes,
    seconds,
    startDateIst,
    endDateIst,
  };
}
