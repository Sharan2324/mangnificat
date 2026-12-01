import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
import { AnimationPreferenceProvider } from "@/components/branding/AnimationPreferenceProvider";
import { FestivalCountdown } from "@/components/public/FestivalCountdown";
import {
  calculateRemainingBreakdown,
  FESTIVAL_END_DATE,
  FESTIVAL_START_DATE,
  getCountdownSnapshot,
  isValidIstCalendarDate,
  parseAuthoritativeIstTimestamp,
  resolveAuthoritativeFestivalConfig,
} from "@/lib/festival/days";

function renderCountdown(initialSnapshot: ReturnType<typeof getCountdownSnapshot>) {
  return renderToStaticMarkup(
    createElement(
      AnimationPreferenceProvider,
      null,
      createElement(FestivalCountdown, { initialSnapshot })
    )
  );
}

describe("Magnificat 2026 Public Countdown Engine & Presentation", () => {
  it("validates authoritative Asia/Kolkata timestamps and rejects invalid or missing overrides safely", () => {
    expect(isValidIstCalendarDate("2026-12-01")).toBe(true);
    expect(isValidIstCalendarDate("2026-02-30")).toBe(false);
    expect(parseAuthoritativeIstTimestamp("2026-12-01T17:30:00+05:30")).not.toBeNull();
    // Require explicit offset/Z so visitor or server local TZ cannot distort opening time
    expect(parseAuthoritativeIstTimestamp("2026-12-01T17:30:00")).toBeNull();

    const dateOnly = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: { startDate: "2026-12-01", endDate: "2026-12-12" },
    });
    expect(dateOnly.isValid).toBe(true);
    expect(dateOnly.configStatus).toBe("PERIOD_START");
    expect(dateOnly.openingTimeConfigured).toBe(false);
    expect(dateOnly.openingAtIso).toBeNull();

    const confirmed = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
        openingAtIso: "2026-12-01T18:15:00+05:30",
        liveHeadline: "Magnificat 2026 Opening Gala Is Live!",
      },
    });
    expect(confirmed.isValid).toBe(true);
    expect(confirmed.configStatus).toBe("CONFIRMED");
    expect(confirmed.openingTimeConfigured).toBe(true);
    expect(confirmed.openingAtIso).toBe("2026-12-01T12:45:00.000Z");

    const invalidDate = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: { startDate: "not-a-date", endDate: "2026-12-12" },
    });
    expect(invalidDate.isValid).toBe(false);
    expect(invalidDate.configStatus).toBe("INVALID");

    const invalidOpening = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
        openingAtIso: "2026-12-01T18:00:00",
      },
    });
    expect(invalidOpening.isValid).toBe(false);
    expect(invalidOpening.configStatus).toBe("INVALID");

    const missingExplicit = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: false,
      requireExplicitConfig: true,
    });
    expect(missingExplicit.isValid).toBe(false);
    expect(missingExplicit.configStatus).toBe("MISSING");
  });

  it("computes remaining D/H/M/S against configured opening timestamp and replaces countdown at zero without negative drift", () => {
    const config = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: FESTIVAL_START_DATE,
        endDate: FESTIVAL_END_DATE,
        openingAtIso: "2026-12-01T18:00:00+05:30",
      },
    });

    // 2 days, 3 hours, 4 minutes, 5 seconds prior to Dec 1 18:00 IST
    const targetMs = Date.parse("2026-12-01T18:00:00+05:30");
    const deltaMs = (((2 * 24 + 3) * 60 + 4) * 60 + 5) * 1000;
    const beforeSnapshot = getCountdownSnapshot(new Date(targetMs - deltaMs), config);
    expect(beforeSnapshot).toMatchObject({
      phase: "BEFORE",
      configStatus: "CONFIRMED",
      openingTimeConfigured: true,
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
    });

    // At exact zero -> phase transitions to LIVE cleanly with zero negative values
    const atZeroSnapshot = getCountdownSnapshot(new Date(targetMs), config);
    expect(atZeroSnapshot).toMatchObject({
      phase: "LIVE",
      activeDayNumber: 1,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });

    // At exclusive end Dec 13 00:00:00 IST -> ENDED
    const endedSnapshot = getCountdownSnapshot(
      new Date("2026-12-13T00:00:00+05:30"),
      config
    );
    expect(endedSnapshot.phase).toBe("ENDED");
    expect(endedSnapshot.targetIso).toBe("2026-12-12T18:30:00.000Z");
    expect(endedSnapshot.days).toBe(0);
    expect(endedSnapshot.seconds).toBe(0);

    expect(calculateRemainingBreakdown(-5000)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });

  it("renders BEFORE, LIVE, ENDED, and UNAVAILABLE SSR states with polite status and non-disruptive ticking regions", () => {
    const config = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
        openingAtIso: "2026-12-01T18:00:00+05:30",
        liveHeadline: "Carols & Illumination Begin!",
      },
    });

    const beforeHtml = renderCountdown(
      getCountdownSnapshot(new Date("2026-11-29T18:00:00+05:30"), config)
    );
    expect(beforeHtml).toContain('aria-live="off"');
    expect(beforeHtml).toContain('aria-live="polite"');
    expect(beforeHtml).toContain("Days");
    expect(beforeHtml).toContain("Hours");
    expect(beforeHtml).toContain("Minutes");
    expect(beforeHtml).toContain("Seconds");
    expect(beforeHtml).toContain("Asia/Kolkata (IST)");
    expect(beforeHtml).toContain("Configured Opening:");

    const liveHtml = renderCountdown(
      getCountdownSnapshot(new Date("2026-12-01T18:00:05+05:30"), config)
    );
    expect(liveHtml).toContain('data-testid="countdown-live-state"');
    expect(liveHtml).toContain("Carols &amp; Illumination Begin!");
    expect(liveHtml).not.toContain(">Seconds<");

    const invalidConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: { startDate: "bad", endDate: "bad" },
    });
    const unavailableHtml = renderCountdown(
      getCountdownSnapshot(new Date("2026-11-28T10:00:00+05:30"), invalidConfig)
    );
    expect(unavailableHtml).toContain('data-testid="countdown-unavailable-state"');
    expect(unavailableHtml).toContain("Awaiting Schedule Confirmation");
    expect(unavailableHtml).not.toContain("NaN");
  });
});
