import { describe, expect, it } from "vitest";
import {
  FESTIVAL_END_DATE,
  FESTIVAL_START_DATE,
  FESTIVAL_TOTAL_DAYS,
  getCountdownSnapshot,
  getFestivalDays,
  isFestivalDateUnlocked,
} from "@/lib/festival/days";
import {
  FESTIVAL_EVENT_THEMES,
  INTERACTIVE_CHRISTMAS_OBJECTS,
  resolveEventTheme,
} from "@/lib/festival/themes";

describe("Phase 4 Festival Calendar, Countdown & Theme Engine", () => {
  it("computes deterministic Asia/Kolkata festival days and midnight unlock boundaries", () => {
    // 2026-11-30T18:29:59Z === 2026-11-30 23:59:59 IST (Day 1 locked)
    const oneSecBeforeDec1 = new Date("2026-11-30T18:29:59.000Z");
    expect(isFestivalDateUnlocked("2026-12-01", oneSecBeforeDec1)).toBe(false);
    expect(getCountdownSnapshot(oneSecBeforeDec1)).toMatchObject({
      phase: "BEFORE",
      currentIstDate: "2026-11-30",
      activeDayNumber: null,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 1,
    });

    // 2026-11-30T18:30:00Z === 2026-12-01 00:00:00 IST (Day 1 unlocked, Day 2 locked)
    const exactDec1MidnightIst = new Date("2026-11-30T18:30:00.000Z");
    expect(isFestivalDateUnlocked("2026-12-01", exactDec1MidnightIst)).toBe(true);
    expect(isFestivalDateUnlocked("2026-12-02", exactDec1MidnightIst)).toBe(false);

    const days = getFestivalDays(
      new Date("2026-12-05T06:00:00.000Z"),
      FESTIVAL_START_DATE,
      FESTIVAL_END_DATE
    );
    expect(days).toHaveLength(FESTIVAL_TOTAL_DAYS);
    expect(days[0]).toMatchObject({
      dayNumber: 1,
      dateIst: "2026-12-01",
      isReleased: true,
      isToday: false,
      isArchive: true,
    });
    expect(days[4]).toMatchObject({
      dayNumber: 5,
      dateIst: "2026-12-05",
      isReleased: true,
      isToday: true,
      isArchive: false,
    });
    expect(days[5]).toMatchObject({
      dayNumber: 6,
      dateIst: "2026-12-06",
      isReleased: false,
      isToday: false,
      isArchive: false,
    });
  });

  it("provides 12 distinct chapter themes and 7 interactive Christmas props + Santa animations", () => {
    expect(FESTIVAL_EVENT_THEMES).toHaveLength(12);
    expect(new Set(FESTIVAL_EVENT_THEMES.map((t) => t.themeKey)).size).toBe(12);

    const uniquePoses = new Set(FESTIVAL_EVENT_THEMES.map((t) => t.santaPose));
    expect(uniquePoses.size).toBe(7);

    expect(INTERACTIVE_CHRISTMAS_OBJECTS.map((o) => o.id)).toEqual([
      "tree",
      "ornaments",
      "mailbox",
      "scrapbook",
      "telephone",
      "gift-box",
      "treasure-map",
    ]);

    expect(
      resolveEventTheme({ startsAt: new Date("2026-12-07T09:00:00+05:30") })
        .dayNumber
    ).toBe(7);
    expect(
      resolveEventTheme({ metadata: { themeKey: "powder-twilight" } }).dayNumber
    ).toBe(3);
  });
});
