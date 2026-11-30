"use client";

import Link from "next/link";
import { useState } from "react";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import { FestivalCountdown } from "@/components/public/FestivalCountdown";
import { SantaCompanion } from "@/components/public/StorybookArt";
import {
  CHRISTMAS_JOURNEY_MILESTONES,
  type JourneyMilestoneIcon,
  resolveCountdownSantaPose,
  resolveJourneyStageIndex,
  resolveJourneyStatusLabel,
} from "@/lib/festival/countdown-journey";
import type {
  CountdownSnapshot,
  FestivalCountdownConfig,
} from "@/lib/festival/days";
import { useCountdownClock } from "@/lib/hooks/use-countdown-clock";
import { ChristmasEveVillageScene } from "./ChristmasEveVillageScene";

export interface CountdownHighlightBlock {
  id: string;
  section: string;
  title: string;
  subtitle: string | null;
  body: string | null;
}

export interface CountdownMusicInfo {
  configured: boolean;
  audioUrl: string | null;
  title: string | null;
  artist: string | null;
  caption: string | null;
}

function JourneyMilestoneArt({
  kind,
  active,
}: {
  kind: JourneyMilestoneIcon;
  active: boolean;
}) {
  const stroke = active ? "#9B1C1C" : "#1E3A5F";
  const accent = active ? "#F59E0B" : "#14532D";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className="block h-12 w-12 shrink-0"
    >
      <circle
        cx="32"
        cy="32"
        r="29"
        fill={active ? "#FFF8EB" : "#F5F8FB"}
        stroke={stroke}
        strokeWidth="2.2"
      />
      {kind === "sleigh" && (
        <g>
          <path d="M16 36 L44 36 L40 44 L20 44 Z" fill="#9B1C1C" />
          <path
            d="M14 48 Q32 52 50 43"
            fill="none"
            stroke="#B45309"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <rect x="24" y="24" width="16" height="12" rx="2" fill="#F59E0B" />
          <circle cx="48" cy="20" r="3" fill="#D97706" />
        </g>
      )}
      {kind === "village" && (
        <g>
          <rect x="17" y="30" width="30" height="18" rx="1.5" fill="#9B1C1C" />
          <polygon points="14,31 32,16 50,31" fill="#14532D" />
          <rect x="23" y="36" width="7" height="7" fill="#FDE68A" />
          <rect x="34" y="36" width="7" height="7" fill="#FDE68A" />
        </g>
      )}
      {kind === "pines" && (
        <g>
          <polygon points="24,18 15,38 33,38" fill="#14532D" />
          <polygon points="38,22 28,44 48,44" fill="#1E5B3A" />
          <path
            d="M14 48 Q32 42 50 48"
            fill="none"
            stroke="#C89D54"
            strokeWidth="2.5"
          />
        </g>
      )}
      {kind === "lantern-tree" && (
        <g>
          <polygon points="32,15 19,38 45,38" fill={accent} />
          <rect x="29" y="38" width="6" height="9" fill="#78350F" />
          <circle cx="32" cy="15" r="4" fill="#F59E0B" />
          <circle cx="27" cy="31" r="2.2" fill="#FDE68A" />
          <circle cx="36" cy="34" r="2.2" fill="#FDE68A" />
        </g>
      )}
      {kind === "festival-bell" && (
        <g>
          <path
            d="M32 16 C24 16, 21 25, 19 41 L45 41 C43 25, 40 16, 32 16 Z"
            fill="#F59E0B"
            stroke="#78350F"
            strokeWidth="1.8"
          />
          <circle cx="32" cy="45" r="3.2" fill="#78350F" />
        </g>
      )}
    </svg>
  );
}

export function CountdownStorybookExperience({
  initialSnapshot,
  festivalDates,
  musicConfig,
  publicEventCount,
  highlightBlocks,
}: {
  initialSnapshot: CountdownSnapshot;
  festivalDates: {
    startDate: string;
    endDate: string;
    config: FestivalCountdownConfig;
  };
  musicConfig: CountdownMusicInfo;
  publicEventCount: number;
  highlightBlocks: CountdownHighlightBlock[];
}) {
  const { effectiveAnimationsEnabled } = useAnimationPreference();
  const [motionPaused, setMotionPaused] = useState(false);

  const liveSnapshot = useCountdownClock(initialSnapshot);
  const effectiveSceneMotion = effectiveAnimationsEnabled && !motionPaused;
  const activeStageIndex = resolveJourneyStageIndex(liveSnapshot);
  const santaPose = resolveCountdownSantaPose(liveSnapshot.phase);
  const journeyStatusLabel = resolveJourneyStatusLabel(liveSnapshot);

  return (
    <div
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
          />
        </div>
      </section>

      {/* C. Christmas Journey Storytelling Milestones */}
      <section
        aria-labelledby="christmas-journey-heading"
        className="storybook-paper rounded-2xl p-5 shadow-sm sm:p-7"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#14532D]">
              Storybook Trail
            </p>
            <h2
              id="christmas-journey-heading"
              className="storybook-heading countdown-section-title mt-1 text-2xl font-bold text-[#7F1D1D]"
            >
              Milestones Along Santa&apos;s Christmas Journey
            </h2>
          </div>
          <p className="storybook-sans text-xs font-medium text-[#57534E]">
            Visual storybook progression · Live phase synced
          </p>
        </div>

        <ol className="relative mt-6 grid grid-cols-1 gap-4 md:grid-cols-5">
          {CHRISTMAS_JOURNEY_MILESTONES.map((step, index) => {
            const isCurrent = activeStageIndex === index;
            const isCompleted =
              activeStageIndex > index ||
              liveSnapshot.phase === "ENDED";

            return (
              <li
                key={step.id}
                aria-current={isCurrent ? "step" : undefined}
                data-milestone-state={
                  isCurrent ? "current" : isCompleted ? "completed" : "upcoming"
                }
                className={`countdown-milestone-card relative flex gap-3.5 rounded-xl border p-4 shadow-sm md:flex-col md:items-start ${
                  isCurrent
                    ? "border-[#9B1C1C] bg-[#FFF8F0] ring-1 ring-[#C89D54]"
                    : isCompleted
                      ? "border-[#2D6A4F] bg-[#F4FAF6]"
                      : "border-[#D6C5A7] bg-white"
                }`}
              >
                <div className="flex shrink-0 flex-col items-center gap-2 md:w-full md:flex-row md:justify-between">
                  <JourneyMilestoneArt
                    kind={step.iconKind}
                    active={isCurrent || isCompleted}
                  />
                  <span
                    className={`storybook-sans rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isCurrent
                        ? "bg-[#9B1C1C] text-white"
                        : isCompleted
                          ? "bg-[#14532D] text-white"
                          : "bg-[#F3E9D7] text-[#5C3D24]"
                    }`}
                  >
                    {isCurrent
                      ? "Current"
                      : isCompleted
                        ? "Reached"
                        : `Step ${step.stepNumber}`}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="storybook-heading text-base font-bold text-[#1E1B18]">
                    {step.title}
                  </h3>
                  <p className="storybook-sans countdown-prose text-xs leading-relaxed text-[#44403C]">
                    {step.subtitle}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* D. Verified Event Information */}
      <section
        aria-labelledby="verified-info-heading"
        className="storybook-paper rounded-2xl p-5 shadow-sm sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
              Confirmed Details
            </p>
            <h2
              id="verified-info-heading"
              className="storybook-heading countdown-section-title mt-1 text-2xl font-bold text-[#7F1D1D]"
            >
              Magnificat 2026 Verified Overview
            </h2>
          </div>
        </div>

        <dl className="storybook-sans mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#D6C5A7] bg-white p-4">
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Festival Name
            </dt>
            <dd className="storybook-heading mt-1 text-lg font-bold text-[#1E1B18]">
              Magnificat · Christmas 2026
            </dd>
            <dd className="mt-1 text-xs text-[#44403C]">
              Presented by Christ Music Society
            </dd>
          </div>

          <div className="rounded-xl border border-[#D6C5A7] bg-white p-4">
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Festival Dates
            </dt>
            <dd className="storybook-heading mt-1 text-lg font-bold text-[#14532D]">
              December 1–12, 2026
            </dd>
            <dd className="mt-1 text-xs text-[#44403C]">
              All times tracked in Asia/Kolkata (IST)
            </dd>
          </div>

          <div className="rounded-xl border border-[#D6C5A7] bg-white p-4">
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Opening Time Status
            </dt>
            <dd className="mt-1 text-sm font-bold text-[#78350F]">
              {liveSnapshot.phase === "UNAVAILABLE" ? (
                "Awaiting schedule confirmation"
              ) : liveSnapshot.openingTimeConfigured &&
                liveSnapshot.openingAtIso &&
                liveSnapshot.openingLabelIst ? (
                <time dateTime={liveSnapshot.openingAtIso}>
                  {liveSnapshot.openingLabelIst}
                </time>
              ) : (
                "Opening time pending official confirmation"
              )}
            </dd>
            <dd className="mt-1 text-xs text-[#44403C]">
              {liveSnapshot.phase === "UNAVAILABLE"
                ? "Valid opening details will display once confirmed."
                : liveSnapshot.openingTimeConfigured
                  ? "Synchronized directly with festival opening config."
                  : "Currently counting toward December 1, 2026 (IST)."}
            </dd>
          </div>

          <div className="rounded-xl border border-[#D6C5A7] bg-white p-4">
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Public Events Directory
            </dt>
            <dd className="storybook-heading mt-1 text-lg font-bold text-[#1E3A5F]">
              {publicEventCount > 0
                ? `${publicEventCount} Published ${publicEventCount === 1 ? "Event" : "Events"}`
                : "Directory Open Soon"}
            </dd>
            <dd className="mt-1 text-xs text-[#44403C]">
              {publicEventCount > 0
                ? "Public event chapters ready to browse without login."
                : "Published public festival events appear as released."}
            </dd>
          </div>
        </dl>

        <div className="mt-5">
          <BackgroundMusicControl config={musicConfig} />
        </div>

        {highlightBlocks.length > 0 && (
          <div className="mt-6 space-y-3 border-t border-[#D6C5A7] pt-5">
            <h3 className="storybook-heading text-lg font-bold text-[#1E3A5F]">
              Published Highlights
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              {highlightBlocks.map((block) => (
                <article
                  key={block.id}
                  className="rounded-xl border border-[#D6C5A7] bg-white p-4"
                >
                  <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#14532D]">
                    {block.section}
                  </p>
                  <p className="storybook-heading mt-1 text-base font-bold text-[#1E1B18]">
                    {block.title}
                  </p>
                  {block.subtitle && (
                    <p className="storybook-sans text-xs font-medium text-[#57534E]">
                      {block.subtitle}
                    </p>
                  )}
                  {block.body && (
                    <p className="storybook-sans countdown-prose mt-1.5 text-sm text-[#292524]">
                      {block.body}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* E. Clear Public Navigation & CTAs (Zero private /community or /gallery links) */}
      <section
        aria-labelledby="countdown-explore-heading"
        className="storybook-paper rounded-2xl p-5 shadow-sm sm:p-7"
      >
        <h2
          id="countdown-explore-heading"
          className="storybook-heading countdown-section-title text-2xl font-bold text-[#7F1D1D]"
        >
          Continue Exploring Magnificat
        </h2>
        <p className="storybook-sans countdown-prose mt-1.5 text-sm text-[#44403C]">
          Visit public festival pages anytime without signing in.
        </p>

        <nav
          aria-label="Countdown destinations"
          className="storybook-sans mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-[#9B1C1C] bg-white px-4 py-2.5 text-center text-sm font-bold text-[#9B1C1C] hover:bg-[#FFF0EE]"
          >
            Return to Home
          </Link>
          <Link
            href="/events"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#9B1C1C] px-4 py-2.5 text-center text-sm font-bold text-white shadow-sm hover:bg-[#7F1D1D]"
          >
            Explore Events
          </Link>
          <Link
            href="/schedule"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#14532D] px-4 py-2.5 text-center text-sm font-bold text-white shadow-sm hover:bg-[#0F3F22]"
          >
            Schedule
          </Link>
          <Link
            href="/announcements"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-center text-sm font-bold text-white shadow-sm hover:bg-[#162C49]"
          >
            Announcements
          </Link>
        </nav>
      </section>
    </div>
  );
}
