"use client";

import { useState } from "react";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import { FestivalCountdown } from "@/components/public/FestivalCountdown";
import { SantaCompanion } from "@/components/public/StorybookArt";
import {
  resolveCountdownSantaPose,
  resolveJourneyStatusLabel,
} from "@/lib/festival/countdown-journey";
import type {
  CountdownSnapshot,
  FestivalCountdownConfig,
} from "@/lib/festival/days";
import { useCountdownClock } from "@/lib/hooks/use-countdown-clock";
import { ChristmasEveVillageScene } from "./ChristmasEveVillageScene";

export function CountdownStorybookExperience({
  initialSnapshot,
  festivalDates,
}: {
  initialSnapshot: CountdownSnapshot;
  festivalDates: {
    startDate: string;
    endDate: string;
    config: FestivalCountdownConfig;
  };
}) {
  const { effectiveAnimationsEnabled } = useAnimationPreference();
  const [motionPaused, setMotionPaused] = useState(false);

  const liveSnapshot = useCountdownClock(initialSnapshot, {
    enableServerRefresh: true,
  });
  const effectiveSceneMotion = effectiveAnimationsEnabled && !motionPaused;
  const santaPose = resolveCountdownSantaPose(liveSnapshot.phase);
  const journeyStatusLabel = resolveJourneyStatusLabel(liveSnapshot);

  return (
    <div
      id="countdown"
      data-testid="dedicated-countdown-page"
      data-animations-enabled={effectiveSceneMotion ? "true" : "false"}
      className="storybook-stage space-y-8"
    >
      {/* A. Storybook Hero + B. Authoritative Live Countdown Focal Centerpiece */}
      <section
        aria-labelledby="countdown-page-heading"
        data-motion-paused={!effectiveSceneMotion ? "true" : "false"}
        className="storybook-paper countdown-page-hero rounded-2xl p-5 shadow-sm sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6C5A7] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="storybook-sans inline-flex items-center rounded-full bg-[#14532D] px-3 py-1 text-xs font-bold text-white">
              Magnificat · Christmas 2026
            </span>
            <span className="storybook-sans inline-flex items-center rounded-full border border-[#C89D54] bg-[#FFF8EB] px-3 py-1 text-xs font-semibold text-[#78350F]">
              {journeyStatusLabel}
            </span>
          </div>

          {/* WCAG 2.2.2 pause control for ambient scene animations; changing label omits aria-pressed */}
          <button
            type="button"
            onClick={() => setMotionPaused((prev) => !prev)}
            className="storybook-sans inline-flex min-h-11 items-center rounded-md border border-[#92400E] bg-white px-4 py-2 text-xs font-semibold text-[#78350F] hover:bg-[#FEF3C7]"
          >
            {motionPaused ? "Play scene motion" : "Pause scene motion"}
          </button>
        </div>

        {/* Storybook Page Header + Santa Companion Medallion */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.65fr_auto] lg:items-center">
          <div className="min-w-0 space-y-3">
            <h1
              id="countdown-page-heading"
              className="storybook-heading countdown-hero-title font-bold text-[#7F1D1D]"
            >
              Countdown to Magnificat 2026
            </h1>
            <p className="storybook-sans storybook-prose countdown-prose text-sm text-[#292524] sm:text-base">
              Step inside Santa&apos;s snow-lit storybook trail as Christ Music
              Society counts down to December 1–12, 2026 in Asia/Kolkata (IST).
            </p>
          </div>

          <div className="flex items-center gap-4 self-start rounded-xl border border-[#D6C5A7] bg-[#FFF8F0] px-4 py-3 shadow-sm lg:self-center">
            <SantaCompanion pose={santaPose} accentHex="#9B1C1C" size="md" />
            <div className="storybook-sans min-w-0 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#14532D]">
                Storybook Guide
              </p>
              <p className="text-sm font-semibold text-[#1E1B18]">
                Santa&apos;s Journey Log
              </p>
              <p className="text-xs text-[#44403C]">
                {festivalDates.startDate} to {festivalDates.endDate} IST
              </p>
            </div>
          </div>
        </div>

        {/* Illustrated 2D Christmas Eve Landscape */}
        <div className="mt-6">
          <ChristmasEveVillageScene
            phase={liveSnapshot.phase}
            motionPaused={!effectiveSceneMotion}
          />
        </div>

        {/* Primary Shared Live Countdown Module (same single source of truth as '/') */}
        <div
          data-testid="dedicated-countdown-stage"
          className="mt-6"
        >
          <FestivalCountdown
            key={`dedicated-${initialSnapshot.configStatus}:${initialSnapshot.openingAtIso ?? "none"}`}
            initialSnapshot={initialSnapshot}
            enableServerRefresh={false}
          />
        </div>
      </section>

    </div>
  );
}
