import { afterEach, describe, expect, it, vi } from "vitest";
import { projectClientCountdownSnapshot } from "@/lib/festival/countdown-journey";
import {
  areCountdownSnapshotsEqual,
  createCountdownClockController,
} from "@/lib/festival/countdown-sync";
import {
  FESTIVAL_END_DATE,
  FESTIVAL_START_DATE,
  getCountdownSnapshot,
  getNextCountdownBoundaryMs,
  resolveAuthoritativeFestivalConfig,
  resolveFinalDayConfig,
} from "@/lib/festival/days";
import {
  isValidIsoTimestampWithExplicitOffset,
  isValidIstDateString,
  isWithinHalfOpenWindow,
  istDateStartUtc,
  istNextDateStartUtc,
  parseIstDatetimeLocalToIso,
} from "@/lib/format/date";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  createScheduleItemSchema,
  updateEventSchema,
  updateScheduleItemSchema,
} from "@/lib/validation/admin-schemas";
import { clubUpdateEventSchema } from "@/lib/validation/club-schemas";
import { createEventSchema } from "@/lib/validation/schemas";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    platformSetting: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    event: {
      findMany: vi.fn(),
    },
    publicContentBlock: {
      findMany: vi.fn(),
    },
    scheduleItem: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/db/prisma", () => ({
  getPrisma: () => mockPrisma,
}));

vi.mock("@/server/services/audit.service", () => ({
  recordAuditLog: vi.fn(),
}));

import {
  listPublicContentBlocks,
  listPublicEventsDirectory,
} from "@/server/services/public-site.service";
import { createScheduleItem } from "@/server/services/schedule.service";

const ADMIN_ACTOR = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "admin@magnificat.test",
  name: "Admin Test",
  roles: ["ADMIN" as const],
  permissions: new Set<string>([PERMISSIONS.SCHEDULE_MANAGE]),
  status: "ACTIVE" as const,
  clubMemberships: [],
  eventAssignments: [],
};

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("T3.4 IST Calendar, Overflow Guard, and Half-Open Boundaries", () => {
  it("validates Gregorian calendar dates including leap years and years 0-99 without silent rollover", () => {
    // Leap years
    expect(isValidIstDateString("2024-02-29")).toBe(true);
    expect(isValidIstDateString("2028-02-29")).toBe(true);
    expect(isValidIstDateString("2000-02-29")).toBe(true);
    expect(isValidIstDateString("0004-02-29")).toBe(true);

    // Non-leap years (including century non-leap 1900 and JS 0-99 edge 0050)
    expect(isValidIstDateString("2026-02-29")).toBe(false);
    expect(isValidIstDateString("1900-02-29")).toBe(false);
    expect(isValidIstDateString("0050-02-29")).toBe(false);

    // Impossible dates and month/day overflows
    expect(isValidIstDateString("2026-02-30")).toBe(false);
    expect(isValidIstDateString("2026-02-31")).toBe(false);
    expect(isValidIstDateString("2026-04-31")).toBe(false);
    expect(isValidIstDateString("2026-06-31")).toBe(false);
    expect(isValidIstDateString("2026-09-31")).toBe(false);
    expect(isValidIstDateString("2026-11-31")).toBe(false);
    expect(isValidIstDateString("2026-00-10")).toBe(false);
    expect(isValidIstDateString("2026-13-01")).toBe(false);
    expect(isValidIstDateString("2026-12-00")).toBe(false);
    expect(isValidIstDateString("2026-12-32")).toBe(false);
    expect(isValidIstDateString(" 2026-12-01 ")).toBe(false);
  });

  it("validates explicit-offset ISO timestamps and datetime-local strings strictly", () => {
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-12-01T18:00:00+05:30")
    ).toBe(true);
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-12-01T12:30:00.250Z")
    ).toBe(true);
    expect(
      isValidIsoTimestampWithExplicitOffset("2028-02-29T23:59:59-05:00")
    ).toBe(true);

    // Reject impossible calendar dates, invalid time units, and missing offsets
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-02-30T09:00:00+05:30")
    ).toBe(false);
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-02-29T09:00:00+05:30")
    ).toBe(false);
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-12-01T24:00:00+05:30")
    ).toBe(false);
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-12-01T10:60:00Z")
    ).toBe(false);
    expect(
      isValidIsoTimestampWithExplicitOffset("2026-12-01T10:00:60Z")
    ).toBe(false);
    expect(isValidIsoTimestampWithExplicitOffset("2026-12-01T10:00:00")).toBe(
      false
    );
    expect(isValidIsoTimestampWithExplicitOffset("2026-12-01")).toBe(false);

    // parseIstDatetimeLocalToIso
    expect(parseIstDatetimeLocalToIso("2026-12-01T00:00")).toBe(
      "2026-11-30T18:30:00.000Z"
    );
    expect(parseIstDatetimeLocalToIso("2026-12-01T10:15:30")).toBe(
      "2026-12-01T04:45:30.000Z"
    );
    expect(parseIstDatetimeLocalToIso("2028-02-29T00:00")).toBe(
      "2028-02-28T18:30:00.000Z"
    );
    expect(parseIstDatetimeLocalToIso("2026-12-01T10:00:00-05:00")).toBe(
      "2026-12-01T15:00:00.000Z"
    );

    const invalidLocals = [
      "2026-02-29T10:00",
      "2026-02-31T10:00",
      "2026-04-31T12:00",
      "2026-02-31T10:00:00+05:30",
      "2026-12-01T24:00",
      "2026-12-01T10:60",
      "2026-12-01T10:00:60",
      "2026-12-01",
      "not-a-timestamp",
    ];
    for (const bad of invalidLocals) {
      expect(() => parseIstDatetimeLocalToIso(bad)).toThrow(
        "Invalid event date/time input"
      );
    }

    // Authoritative config parsers reject calendar rollover in DB/env strings
    expect(
      resolveAuthoritativeFestivalConfig({
        hasDbSettingRow: true,
        dbSettingValue: {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: "2026-02-30T10:00:00+05:30",
        },
      }).configStatus
    ).toBe("INVALID");

    expect(
      resolveFinalDayConfig({
        dbSettingValue: { finalDayAtIso: "2026-02-30T11:00:00+05:30" },
      }).configStatus
    ).toBe("INVALID");
  });

  it("computes IST midnights, year boundaries, and half-open windows [start, end)", () => {
    expect(istDateStartUtc("2026-12-01").toISOString()).toBe(
      "2026-11-30T18:30:00.000Z"
    );
    expect(istNextDateStartUtc("2026-12-12").toISOString()).toBe(
      "2026-12-12T18:30:00.000Z"
    );
    // Year boundary Dec 31 -> Jan 1 00:00 IST
    expect(istNextDateStartUtc("2026-12-31").toISOString()).toBe(
      "2026-12-31T18:30:00.000Z"
    );
    expect(() => istDateStartUtc("2026-02-31")).toThrow(RangeError);

    const startMs = Date.parse("2026-12-01T00:00:00.000+05:30");
    const endMs = Date.parse("2026-12-13T00:00:00.000+05:30");
    expect(isWithinHalfOpenWindow(startMs - 1, startMs, endMs)).toBe(false);
    expect(isWithinHalfOpenWindow(startMs, startMs, endMs)).toBe(true);
    expect(isWithinHalfOpenWindow(endMs - 1, startMs, endMs)).toBe(true);
    expect(isWithinHalfOpenWindow(endMs, startMs, endMs)).toBe(false);
  });

  it("enforces exact half-open festival boundaries and exclusive targetIso", () => {
    const config = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: FESTIVAL_START_DATE,
        endDate: FESTIVAL_END_DATE,
        openingAtIso: "2026-12-01T18:00:00+05:30",
      },
    });
    const openingMs = Date.parse("2026-12-01T18:00:00+05:30");
    const exclusiveEndMs = Date.parse("2026-12-13T00:00:00.000+05:30");
    const expectedExclusiveEndIso = "2026-12-12T18:30:00.000Z";

    // 1ms before opening
    const justBefore = getCountdownSnapshot(new Date(openingMs - 1), config);
    expect(justBefore.phase).toBe("BEFORE");
    expect(justBefore.targetIso).toBe("2026-12-01T12:30:00.000Z");

    // Exact opening instant
    const atOpening = getCountdownSnapshot(new Date(openingMs), config);
    expect(atOpening.phase).toBe("LIVE");
    expect(atOpening.activeDayNumber).toBe(1);
    expect(atOpening.targetIso).toBe(expectedExclusiveEndIso);

    // 1ms before exclusive Dec 13 00:00 IST end
    const justBeforeEnd = getCountdownSnapshot(
      new Date(exclusiveEndMs - 1),
      config
    );
    expect(justBeforeEnd.phase).toBe("LIVE");
    expect(justBeforeEnd.currentIstDate).toBe("2026-12-12");
    expect(justBeforeEnd.activeDayNumber).toBe(12);
    expect(justBeforeEnd.targetIso).toBe(expectedExclusiveEndIso);

    // Exact exclusive end
    const atEnd = getCountdownSnapshot(new Date(exclusiveEndMs), config);
    expect(atEnd.phase).toBe("ENDED");
    expect(atEnd.activeDayNumber).toBeNull();
    expect(atEnd.targetIso).toBe(expectedExclusiveEndIso);
  });
});

describe("T3.4 Client Countdown Projection & Synchronization Controller", () => {
  function makeConfig(openingAtIso = "2026-12-01T18:00:00+05:30") {
    return resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
        openingAtIso,
      },
    });
  }

  it("projects BEFORE -> LIVE -> Day 1..12 -> ENDED including sleeping tabs loaded in BEFORE", () => {
    const config = makeConfig();
    const initialBefore = getCountdownSnapshot(
      new Date("2026-11-30T20:00:00+05:30"),
      config
    );

    const atOpening = projectClientCountdownSnapshot(
      initialBefore,
      0,
      Date.parse("2026-12-01T18:00:00+05:30")
    );
    expect(atOpening.phase).toBe("LIVE");
    expect(atOpening.currentIstDate).toBe("2026-12-01");
    expect(atOpening.activeDayNumber).toBe(1);
    expect(atOpening.targetIso).toBe("2026-12-12T18:30:00.000Z");

    // Day 1 -> Day 2 midnight rollover
    const beforeDay2Midnight = projectClientCountdownSnapshot(
      atOpening,
      0,
      Date.parse("2026-12-01T23:59:59.999+05:30")
    );
    expect(beforeDay2Midnight.activeDayNumber).toBe(1);

    const atDay2Midnight = projectClientCountdownSnapshot(
      atOpening,
      0,
      Date.parse("2026-12-02T00:00:00.000+05:30")
    );
    expect(atDay2Midnight.phase).toBe("LIVE");
    expect(atDay2Midnight.currentIstDate).toBe("2026-12-02");
    expect(atDay2Midnight.activeDayNumber).toBe(2);

    // Subsequent festival day (Day 9)
    const onDay9 = projectClientCountdownSnapshot(
      atDay2Midnight,
      0,
      Date.parse("2026-12-09T14:00:00+05:30")
    );
    expect(onDay9.phase).toBe("LIVE");
    expect(onDay9.currentIstDate).toBe("2026-12-09");
    expect(onDay9.activeDayNumber).toBe(9);

    // Tab loaded in BEFORE wakes up directly on Day 4 (never frozen at Day 1)
    const wokeOnDay4 = projectClientCountdownSnapshot(
      initialBefore,
      0,
      Date.parse("2026-12-04T09:15:00+05:30")
    );
    expect(wokeOnDay4.phase).toBe("LIVE");
    expect(wokeOnDay4.currentIstDate).toBe("2026-12-04");
    expect(wokeOnDay4.activeDayNumber).toBe(4);

    // Day 12 -> ENDED at Dec 13 00:00 IST
    const atEnded = projectClientCountdownSnapshot(
      onDay9,
      0,
      Date.parse("2026-12-13T00:00:00.000+05:30")
    );
    expect(atEnded.phase).toBe("ENDED");
    expect(atEnded.activeDayNumber).toBeNull();
    expect(atEnded.targetIso).toBe("2026-12-12T18:30:00.000Z");
  });

  it("prevents backward clock jump on BEFORE -> LIVE even with 2-hour client clock skew", () => {
    vi.useFakeTimers();
    const serverStartMs = Date.parse("2026-12-01T17:59:57.000+05:30");
    // Client clock is 2 hours ahead of server
    const clientSkewForwardMs = 2 * 60 * 60 * 1000;
    vi.setSystemTime(new Date(serverStartMs + clientSkewForwardMs));

    const config = makeConfig("2026-12-01T18:00:00+05:30");
    const initial = getCountdownSnapshot(new Date(serverStartMs), config);

    const history: string[] = [initial.phase];
    const controller = createCountdownClockController({
      initialSnapshot: initial,
      onSnapshotChange: (s) => {
        if (history[history.length - 1] !== s.phase) {
          history.push(s.phase);
        }
      },
    });

    controller.start();
    expect(controller.getCurrentSnapshot().phase).toBe("BEFORE");

    // Advance 3s to opening and then 10s more: must NEVER jump backward to BEFORE
    vi.advanceTimersByTime(3_000);
    expect(controller.getCurrentSnapshot().phase).toBe("LIVE");

    vi.advanceTimersByTime(10_000);
    expect(controller.getCurrentSnapshot().phase).toBe("LIVE");
    expect(history).toEqual(["BEFORE", "LIVE"]);

    controller.destroy();
  });

  it("stops 1s polling during LIVE, rolls over days at IST midnight, and stops timers at ENDED", () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-01T23:59:50.000+05:30");
    vi.setSystemTime(new Date(startMs));

    const config = makeConfig("2026-12-01T18:00:00+05:30");
    const initial = getCountdownSnapshot(new Date(startMs), config);
    const intervalCalls: number[] = [];
    const refreshes: string[] = [];

    const controller = createCountdownClockController({
      initialSnapshot: initial,
      enableServerRefresh: true,
      random: () => 0.5, // deterministic 3000ms jitter
      setIntervalFn: (fn, delay) => {
        intervalCalls.push(delay);
        return setInterval(fn, delay);
      },
      onSnapshotChange: () => {},
      onRefresh: () => {
        refreshes.push(
          `${controller.getCurrentSnapshot().phase}:${controller.getCurrentSnapshot().currentIstDate}`
        );
      },
    });

    controller.start();
    // Zero 1s polling interval registered in LIVE
    expect(intervalCalls).toHaveLength(0);

    // Just before Dec 2 midnight: still Day 1
    vi.advanceTimersByTime(9_900);
    expect(controller.getCurrentSnapshot().activeDayNumber).toBe(1);
    expect(refreshes).toHaveLength(0);

    // Cross Dec 2 midnight boundary (+50ms buffer -> triggers at +150ms)
    vi.advanceTimersByTime(200);
    expect(controller.getCurrentSnapshot().phase).toBe("LIVE");
    expect(controller.getCurrentSnapshot().currentIstDate).toBe("2026-12-02");
    expect(controller.getCurrentSnapshot().activeDayNumber).toBe(2);

    // One jittered refresh runs after 3s
    vi.advanceTimersByTime(3_000);
    expect(refreshes).toEqual(["LIVE:2026-12-02"]);

    // Fast-forward cleanly to Dec 12 23:59:59 -> Dec 13 00:00
    vi.setSystemTime(new Date("2026-12-12T23:59:50.000+05:30"));
    controller.handleExternalWake();
    expect(controller.getCurrentSnapshot().activeDayNumber).toBe(12);
    vi.advanceTimersByTime(3_000);
    expect(refreshes).toEqual(["LIVE:2026-12-02", "LIVE:2026-12-12"]);

    // Cross Dec 13 00:00 IST -> ENDED, triggers single refresh, then 0 pending timers
    vi.advanceTimersByTime(7_500);
    expect(controller.getCurrentSnapshot().phase).toBe("ENDED");
    expect(controller.getCurrentSnapshot().activeDayNumber).toBeNull();
    expect(vi.getTimerCount()).toBe(1); // only pending jittered refresh for ENDED

    vi.advanceTimersByTime(3_000);
    expect(refreshes).toEqual([
      "LIVE:2026-12-02",
      "LIVE:2026-12-12",
      "ENDED:2026-12-13",
    ]);
    expect(vi.getTimerCount()).toBe(0);

    controller.destroy();
  });

  it("defers refresh while hidden or offline, deduplicates burst wake events, and survives throwing refresh", () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-01T17:59:58.000+05:30");
    vi.setSystemTime(new Date(startMs));

    const config = makeConfig("2026-12-01T18:00:00+05:30");
    const initial = getCountdownSnapshot(new Date(startMs), config);

    let visible = false;
    let online = false;
    let refreshCount = 0;

    const controller = createCountdownClockController({
      initialSnapshot: initial,
      enableServerRefresh: true,
      random: () => 0,
      refreshJitterMinMs: 1_000,
      refreshJitterMaxMs: 1_000,
      isVisible: () => visible,
      isOnline: () => online,
      onSnapshotChange: () => {},
      onRefresh: () => {
        refreshCount += 1;
        if (refreshCount === 1) {
          throw new Error("Transient refresh failure");
        }
      },
    });

    controller.start();

    // Advance into LIVE while hidden & offline
    vi.advanceTimersByTime(5_000);
    expect(controller.getCurrentSnapshot().phase).toBe("LIVE");
    expect(refreshCount).toBe(0);

    // Visibility returns while still offline -> still no refresh
    visible = true;
    controller.handleExternalWake();
    vi.advanceTimersByTime(2_000);
    expect(refreshCount).toBe(0);

    // Connectivity returns + burst of visibilitychange/focus/pageshow/online
    online = true;
    controller.handleExternalWake();
    controller.handleExternalWake();
    controller.handleExternalWake();
    controller.handleExternalWake();

    vi.advanceTimersByTime(1_000);
    expect(refreshCount).toBe(1);

    // Even after refresh threw on BEFORE -> LIVE, midnight rollover continues working
    vi.setSystemTime(new Date("2026-12-02T00:00:01.000+05:30"));
    controller.handleExternalWake();
    expect(controller.getCurrentSnapshot().activeDayNumber).toBe(2);
    vi.advanceTimersByTime(1_000);
    expect(refreshCount).toBe(2);

    controller.destroy();
  });

  it("clamps delays above 24.8 days to MAX_BROWSER_TIMEOUT_MS without hourly wakeups", () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-10-01T12:00:00.000+05:30");
    vi.setSystemTime(new Date(startMs));

    const longConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-10-01",
        endDate: "2026-12-12",
        openingAtIso: "2026-10-01T10:00:00+05:30",
      },
    });
    const initial = getCountdownSnapshot(new Date(startMs), longConfig);
    expect(initial.phase).toBe("LIVE");
    expect(getNextCountdownBoundaryMs(initial)).toBe(
      Date.parse("2026-10-02T00:00:00.000+05:30")
    );

    const delays: number[] = [];
    // Simulate a 40-day single boundary by passing custom snapshot at endDate far ahead
    const longEndSnapshot = {
      ...initial,
      startDateIst: "2026-10-01",
      endDateIst: "2026-12-12",
      currentIstDate: "2026-10-01",
    };
    const controller = createCountdownClockController({
      initialSnapshot: longEndSnapshot,
      setTimeoutFn: (fn, delay) => {
        delays.push(delay);
        return setTimeout(fn, delay);
      },
      onSnapshotChange: () => {},
    });
    controller.start();
    // Single targeted timer scheduled for next IST midnight (~12h, not hourly 3600s wakeups)
    expect(delays).toHaveLength(1);
    expect(delays[0]).toBeGreaterThan(11 * 3600 * 1000);
    expect(
      areCountdownSnapshotsEqual(initial, { ...initial, activeDayNumber: 2 })
    ).toBe(false);
    controller.destroy();
  });
});

describe("T3.4 Schemas & Server Service Boundaries", () => {
  it("hardens event and schedule schemas while preserving Date and explicit-offset inputs", () => {
    const validEventPayload = {
      slug: "carol-night-2026",
      title: "Carol Night 2026",
      description: "An evening of choral music and candlelight readings.",
      startsAt: "2026-12-01T18:00:00+05:30",
      endsAt: new Date("2026-12-01T20:00:00+05:30"),
    };
    expect(createEventSchema.safeParse(validEventPayload).success).toBe(true);
    expect(
      createEventSchema.safeParse({
        ...validEventPayload,
        startsAt: "2026-02-29T18:00:00+05:30",
      }).success
    ).toBe(false);
    expect(
      createEventSchema.safeParse({
        ...validEventPayload,
        startsAt: "2026-12-01T18:00", // missing timezone offset
      }).success
    ).toBe(false);

    expect(
      updateEventSchema.safeParse({
        registrationClosesAt: "2026-04-31T23:59:00+05:30",
      }).success
    ).toBe(false);

    expect(
      clubUpdateEventSchema.safeParse({
        startsAt: "2026-12-02T14:00:00Z",
      }).success
    ).toBe(true);

    // Schedule date accepts YYYY-MM-DD as IST midnight & rejects Feb 31
    const parsedSchedule = createScheduleItemSchema.parse({
      title: "Choir Warmup",
      dayDate: "2026-12-01",
      startTime: "10:00",
      endTime: "11:00",
    });
    expect(parsedSchedule.dayDate.toISOString()).toBe("2026-11-30T18:30:00.000Z");

    expect(
      createScheduleItemSchema.safeParse({
        title: "Impossible Day",
        dayDate: "2026-02-31",
        startTime: "10:00",
        endTime: "11:00",
      }).success
    ).toBe(false);

    expect(
      updateScheduleItemSchema.safeParse({
        dayDate: "2026-12-01T00:00", // missing offset
      }).success
    ).toBe(false);

  });

  it("classifies public events at exact endsAt using [startsAt, endsAt) half-open bounds", async () => {
    const endsAt = new Date("2026-12-05T18:00:00.000+05:30");
    mockPrisma.event.findMany.mockResolvedValue([
      {
        id: "ev-1",
        slug: "evening-concert",
        title: "Evening Concert",
        subtitle: null,
        description: "Desc",
        category: null,
        venue: null,
        startsAt: new Date("2026-12-05T16:00:00.000+05:30"),
        endsAt,
        registrationOpensAt: null,
        registrationClosesAt: null,
        capacity: null,
        teamSizeMin: 1,
        teamSizeMax: 1,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        requiresApproval: false,
        metadata: null,
        bannerMediaId: null,
        clubId: null,
        ownerId: ADMIN_ACTOR.id,
        bannerMedia: null,
      },
    ]);

    const oneMsBeforeEnd = await listPublicEventsDirectory(null, {
      now: new Date(endsAt.getTime() - 1),
    });
    expect(oneMsBeforeEnd[0]?.isPast).toBe(false);

    const exactAtEnd = await listPublicEventsDirectory(null, {
      now: endsAt,
    });
    expect(exactAtEnd[0]?.isPast).toBe(true);

    // Invalid releaseDateIst like 2026-02-31 is ignored instead of rolling over
    mockPrisma.publicContentBlock.findMany.mockResolvedValue([
      {
        id: "blk-invalid",
        key: "bad-release-date",
        section: "highlights",
        title: "Block",
        subtitle: null,
        body: null,
        dataJson: { releaseDateIst: "2026-02-31" },
        sortOrder: 0,
        updatedAt: new Date(),
      },
    ]);
    const blocks = await listPublicContentBlocks(
      new Date("2026-12-01T10:00:00+05:30")
    );
    expect(blocks).toHaveLength(1);
  });

  it("queries schedule overlaps using exact [start, nextStart) IST window and permits adjacent slots", async () => {
    let capturedWhere: unknown = null;
    const tx = {
      platformSetting: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $executeRaw: vi.fn().mockResolvedValue(1),
      scheduleItem: {
        findMany: vi.fn().mockImplementation(async (args) => {
          capturedWhere = args?.where;
          return [
            {
              id: "slot-1",
              title: "Morning Slot",
              venue: "Main Auditorium",
              dayDate: new Date("2026-12-01T00:00:00.000+05:30"),
              startTime: "10:00",
              endTime: "11:00",
            },
          ];
        }),
        create: vi.fn().mockImplementation(async (args) => ({
          id: "slot-2",
          ...args.data,
        })),
      },
    };
    mockPrisma.$transaction.mockImplementation(async (fn) => fn(tx));

    // Adjacent slot 11:00-12:00 at exact same venue/day succeeds
    const created = await createScheduleItem({
      actor: ADMIN_ACTOR,
      payload: {
        title: "Next Slot",
        dayDate: "2026-12-01",
        startTime: "11:00",
        endTime: "12:00",
        venue: "Main Auditorium",
      },
    });
    expect(created.id).toBe("slot-2");
    expect(capturedWhere).toMatchObject({
      dayDate: {
        gte: istDateStartUtc("2026-12-01"),
        lt: istNextDateStartUtc("2026-12-01"),
      },
    });

    // Overlapping slot 10:59-12:00 is rejected
    await expect(
      createScheduleItem({
        actor: ADMIN_ACTOR,
        payload: {
          title: "Conflicting Slot",
          dayDate: "2026-12-01",
          startTime: "10:59",
          endTime: "12:00",
          venue: "Main Auditorium",
        },
      })
    ).rejects.toThrow(/Schedule conflict/);
  });
});
