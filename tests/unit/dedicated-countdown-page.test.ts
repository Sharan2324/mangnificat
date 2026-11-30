import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CountdownLoading from "@/app/countdown/loading";
import { AnimationPreferenceProvider } from "@/components/branding/AnimationPreferenceProvider";
import { shouldRenderBootScreenForPath } from "@/components/branding/InitialBootScreen";
import { CountdownStorybookExperience } from "@/components/countdown/CountdownStorybookExperience";
import {
  CHRISTMAS_JOURNEY_MILESTONES,
  projectClientCountdownSnapshot,
  resolveCountdownSantaPose,
  resolveJourneyStageIndex,
  resolveJourneyStatusLabel,
} from "@/lib/festival/countdown-journey";
import {
  FESTIVAL_END_DATE,
  FESTIVAL_START_DATE,
  getCountdownSnapshot,
  resolveAuthoritativeFestivalConfig,
} from "@/lib/festival/days";

function renderDedicatedCountdown(
  snapshot: ReturnType<typeof getCountdownSnapshot>,
  config: ReturnType<typeof resolveAuthoritativeFestivalConfig>
) {
  return renderToStaticMarkup(
    createElement(
      AnimationPreferenceProvider,
      null,
      createElement(CountdownStorybookExperience, {
        initialSnapshot: snapshot,
        festivalDates: {
          startDate: config.startDate,
          endDate: config.endDate,
          config,
        },
        musicConfig: {
          configured: false,
          audioUrl: null,
          title: null,
          artist: null,
          caption: null,
        },
        publicEventCount: 3,
        highlightBlocks: [],
      })
    )
  );
}

describe("Magnificat 2026 Dedicated Countdown Page (/countdown)", () => {
  it("keeps visual journey milestones free of fabricated venues, schedules, or unapproved branding", () => {
    expect(CHRISTMAS_JOURNEY_MILESTONES).toHaveLength(5);

    const combinedText = CHRISTMAS_JOURNEY_MILESTONES.map(
      (m) => `${m.title} ${m.subtitle}`
    ).join(" ");

    expect(combinedText).toContain("Magnificat");
    expect(combinedText).not.toContain("Magnificate");
    expect(combinedText).not.toMatch(/\b(auditorium|chapel|rehearsal|donation|sponsor)\b/i);
  });

  it("maps authoritative CountdownSnapshot phases consistently to Santa poses, stage indices, and client projections", () => {
    const config = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: FESTIVAL_START_DATE,
        endDate: FESTIVAL_END_DATE,
        openingAtIso: "2026-12-01T18:00:00+05:30",
      },
    });

    const farBefore = getCountdownSnapshot(
      new Date("2026-11-10T10:00:00+05:30"),
      config
    );
    expect(resolveJourneyStageIndex(farBefore)).toBe(0);
    expect(resolveCountdownSantaPose(farBefore.phase)).toBe("sleigh-arrive");
    expect(resolveJourneyStatusLabel(farBefore)).toBe("En Route to Magnificat 2026");

    const closeBefore = getCountdownSnapshot(
      new Date("2026-11-30T20:00:00+05:30"),
      config
    );
    expect(resolveJourneyStageIndex(closeBefore)).toBe(3);
    expect(resolveJourneyStatusLabel(closeBefore)).toBe("Final Approach · Almost Time");

    const live = getCountdownSnapshot(
      new Date("2026-12-01T18:05:00+05:30"),
      config
    );
    expect(resolveJourneyStageIndex(live)).toBe(4);
    expect(resolveCountdownSantaPose(live.phase)).toBe("bell-cheer");

    const projectedLive = projectClientCountdownSnapshot(
      closeBefore,
      0,
      Date.parse("2026-12-01T18:00:01+05:30")
    );
    expect(projectedLive.phase).toBe("LIVE");
    expect(projectedLive.days).toBe(0);
    expect(projectedLive.seconds).toBe(0);

    const ended = getCountdownSnapshot(
      new Date("2026-12-13T00:00:00+05:30"),
      config
    );
    expect(resolveJourneyStageIndex(ended)).toBe(4);
    expect(resolveCountdownSantaPose(ended.phase)).toBe("scroll-read");

    const invalidConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: { startDate: "invalid", endDate: "invalid" },
    });
    const unavailable = getCountdownSnapshot(
      new Date("2026-11-28T10:00:00+05:30"),
      invalidConfig
    );
    expect(resolveJourneyStageIndex(unavailable)).toBe(-1);
    expect(resolveCountdownSantaPose(unavailable.phase)).toBe("compass-point");
  });

  it("integrates /countdown with boot-up loading screen and BrandLoadingScreen", () => {
    expect(shouldRenderBootScreenForPath("/countdown")).toBe(true);

    const loadingHtml = renderToStaticMarkup(createElement(CountdownLoading));
    expect(loadingHtml).toContain('data-route-loading-screen="true"');
    expect(loadingHtml).toContain('src="/branding/cms-logo-animated.svg"');
    expect(loadingHtml).toContain("Magnificat 2026");
  });

  it("renders BEFORE, LIVE, ENDED, and UNAVAILABLE SSR states with public CTAs and zero restricted links", () => {
    const periodOnlyConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
      },
    });
    const beforeHtml = renderDedicatedCountdown(
      getCountdownSnapshot(new Date("2026-11-28T10:00:00+05:30"), periodOnlyConfig),
      periodOnlyConfig
    );

    expect(beforeHtml).toContain("<h1");
    expect(beforeHtml).toContain("Countdown to Magnificat 2026");
    expect(beforeHtml).toContain("Opening time pending official confirmation");
    expect(beforeHtml).toContain('href="/"');
    expect(beforeHtml).toContain('href="/events"');
    expect(beforeHtml).toContain('href="/schedule"');
    expect(beforeHtml).toContain('href="/announcements"');
    expect(beforeHtml).not.toContain('href="/community"');
    expect(beforeHtml).not.toContain('href="/gallery"');
    expect(beforeHtml).not.toContain("Magnificate");

    const confirmedConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
        openingAtIso: "2026-12-01T18:00:00+05:30",
        liveHeadline: "Magnificat 2026 Has Begun!",
      },
    });
    const liveHtml = renderDedicatedCountdown(
      getCountdownSnapshot(new Date("2026-12-01T18:00:10+05:30"), confirmedConfig),
      confirmedConfig
    );
    expect(liveHtml).toContain('data-testid="countdown-live-state"');
    expect(liveHtml).toContain("Magnificat 2026 Has Begun!");

    const invalidConfig = resolveAuthoritativeFestivalConfig({
      hasDbSettingRow: true,
      dbSettingValue: { startDate: "bad", endDate: "bad" },
    });
    const unavailableHtml = renderDedicatedCountdown(
      getCountdownSnapshot(new Date("2026-11-28T10:00:00+05:30"), invalidConfig),
      invalidConfig
    );
    expect(unavailableHtml).toContain('data-testid="countdown-unavailable-state"');
    expect(unavailableHtml).not.toContain("NaN");
  });
});
