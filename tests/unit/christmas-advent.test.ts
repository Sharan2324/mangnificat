import { describe, expect, it } from "vitest";
import {
  CHRISTMAS_ADVENT_EVENTS,
  getChristmasAdventCalendarSnapshot,
  isChristmasAdventDaySlug,
  resolveChristmasAdventEventAccess,
} from "@/lib/festival/christmas-advent";

describe("Christmas Advent Calendar", () => {
  it("defines exactly the approved nine dates and titles", () => {
    expect(CHRISTMAS_ADVENT_EVENTS).toHaveLength(9);
    expect(CHRISTMAS_ADVENT_EVENTS.map((event) => event.slug)).toEqual(
      Array.from({ length: 9 }, (_, index) => `day-${index + 1}`)
    );
    expect(CHRISTMAS_ADVENT_EVENTS.map((event) => event.unlockDateIst)).toEqual([
      "2026-12-01",
      "2026-12-03",
      "2026-12-05",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(CHRISTMAS_ADVENT_EVENTS[3]?.title).toBe(
      "Capture a Moment While Practising Your Favourite Piece"
    );
    expect(CHRISTMAS_ADVENT_EVENTS[3]?.letterHeading).toBe(
      "A Moment Behind the Music"
    );
    expect(CHRISTMAS_ADVENT_EVENTS[8]?.title).toBe("THE DAY");
    expect(CHRISTMAS_ADVENT_EVENTS[8]?.letterHeading).toBe("The Day");
  });

  it("uses the Asia/Kolkata midnight boundary for server unlock decisions", () => {
    const justBefore = new Date("2026-11-30T18:29:59.999Z");
    const atMidnightIst = new Date("2026-11-30T18:30:00.000Z");

    expect(
      resolveChristmasAdventEventAccess("day-1", justBefore)?.isUnlocked
    ).toBe(false);
    expect(
      resolveChristmasAdventEventAccess("day-1", atMidnightIst)?.isUnlocked
    ).toBe(true);
    expect(
      resolveChristmasAdventEventAccess("day-2", atMidnightIst)?.isUnlocked
    ).toBe(false);
  });

  it("keeps earlier letters open and identifies the next IST unlock", () => {
    const atDayTwo = new Date("2026-12-02T18:30:00.000Z");
    const snapshot = getChristmasAdventCalendarSnapshot(atDayTwo);

    expect(snapshot.events.filter((event) => event.isUnlocked).map((event) => event.day)).toEqual([1, 2]);
    expect(snapshot.nextUnlockAtMs).toBe(
      new Date("2026-12-04T18:30:00.000Z").getTime()
    );
    expect(resolveChristmasAdventEventAccess("day-10", atDayTwo)).toBeNull();
    expect(isChristmasAdventDaySlug("day-10")).toBe(true);
    expect(isChristmasAdventDaySlug("day-9")).toBe(true);
    expect(isChristmasAdventDaySlug("day-ten")).toBe(false);
  });

  it("has no future unlock after Day 9 has become available", () => {
    const snapshot = getChristmasAdventCalendarSnapshot(
      new Date("2026-12-12T18:30:00.000Z")
    );
    expect(snapshot.events.every((event) => event.isUnlocked)).toBe(true);
    expect(snapshot.nextUnlockAtMs).toBeNull();
  });
});
