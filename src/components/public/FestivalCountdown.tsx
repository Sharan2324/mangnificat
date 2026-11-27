"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import {
  FESTIVAL_TOTAL_DAYS,
  getCountdownSnapshot,
  type CountdownSnapshot,
  type FestivalCountdownConfig,
} from "@/lib/festival/days";

function StorybookHollyDivider() {
  return (
    <svg
      viewBox="0 0 180 24"
      aria-hidden="true"
      className="mx-auto h-5 w-40 opacity-95 sm:h-6 sm:w-44"
    >
      <path
        d="M12 14 Q52 4 82 12"
        fill="none"
        stroke="#14532D"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M168 14 Q128 4 98 12"
        fill="none"
        stroke="#14532D"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="83" cy="12" r="2.8" fill="#9B1C1C" />
      <circle cx="97" cy="12" r="2.8" fill="#9B1C1C" />
      <polygon
        points="90,2 92.4,8.2 99,8.6 93.8,12.6 95.5,19 90,15.2 84.5,19 86.2,12.6 81,8.6 87.6,8.2"
        fill="#D6B477"
        stroke="#92400E"
        strokeWidth="0.9"
      />
    </svg>
  );
}

function resolveSnapshotConfig(initial: CountdownSnapshot): FestivalCountdownConfig {
  if (initial.configStatus === "INVALID" || initial.configStatus === "MISSING") {
    return {
      startDate: initial.startDateIst,
      endDate: initial.endDateIst,
      openingAtIso: null,
      openingTimeConfigured: false,
      isValid: false,
      configStatus: initial.configStatus,
      timezone: "Asia/Kolkata",
      liveHeadline: initial.liveHeadline,
      validationError: "Unavailable schedule configuration",
    };
  }

  return {
    startDate: initial.startDateIst,
    endDate: initial.endDateIst,
    openingAtIso: initial.openingTimeConfigured ? initial.openingAtIso : null,
    openingTimeConfigured: initial.openingTimeConfigured,
    isValid: true,
    configStatus: initial.configStatus,
    timezone: "Asia/Kolkata",
    liveHeadline: initial.liveHeadline,
    validationError: null,
  };
}

function CountdownUnitTile({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="magnificat-countdown-tile flex flex-col overflow-hidden rounded-xl border-2 border-[#C89D54] bg-[#FFFDF7] text-center shadow-sm">
      <dt className="border-b border-[#D6C5A7] bg-[#E6F0F7] px-2 py-1 text-[10px] font-bold tracking-[0.16em] text-[#1E3A5F] uppercase sm:py-1.5 sm:text-xs">
        {label}
      </dt>
      <dd className="storybook-heading flex flex-1 items-center justify-center bg-gradient-to-b from-[#FFFDF7] to-[#F8F0DF] px-2 py-2 text-2xl font-bold tabular-nums text-[#8B1A24] sm:py-4 sm:text-4xl md:text-5xl">
        {String(Math.max(0, value)).padStart(2, "0")}
      </dd>
    </div>
  );
}

export function FestivalCountdown({
  initialSnapshot,
}: {
  initialSnapshot: CountdownSnapshot;
}) {
  const { effectiveAnimationsEnabled } = useAnimationPreference();
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(initialSnapshot);
  const serverSkewOffsetRef = useRef<number>(0);

  const config = useMemo(
    () => resolveSnapshotConfig(initialSnapshot),
    [initialSnapshot]
  );

  useEffect(() => {
    serverSkewOffsetRef.current = initialSnapshot.serverNowMs - Date.now();

    if (!config.isValid || snapshot.phase === "ENDED") {
      return undefined;
    }

    const computeNext = () => {
      const adjustedNow = new Date(Date.now() + serverSkewOffsetRef.current);
      const next = getCountdownSnapshot(adjustedNow, config);
      setSnapshot((prev) => {
        if (
          prev.phase === next.phase &&
          prev.configStatus === next.configStatus &&
          prev.days === next.days &&
          prev.hours === next.hours &&
          prev.minutes === next.minutes &&
          prev.seconds === next.seconds &&
          prev.activeDayNumber === next.activeDayNumber
        ) {
          return prev;
        }
        return next;
      });
    };

    const intervalId = window.setInterval(computeNext, 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        computeNext();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [config, initialSnapshot.serverNowMs, snapshot.phase]);

  const headline =
    snapshot.phase === "UNAVAILABLE"
      ? "Magnificat 2026 Opening Schedule Pending"
      : snapshot.phase === "BEFORE"
        ? `Countdown to Magnificate Opening (${snapshot.openingTimeConfigured && snapshot.openingLabelIst ? snapshot.openingLabelIst : `${snapshot.startDateIst} · IST`})`
        : snapshot.phase === "LIVE"
          ? `Festival Live Now — Day ${snapshot.activeDayNumber ?? 1} of ${FESTIVAL_TOTAL_DAYS} (${snapshot.currentIstDate} IST)`
          : `Magnificate 2026 Archive (${snapshot.startDateIst} – ${snapshot.endDateIst} IST)`;

  const phaseAnnouncement =
    snapshot.phase === "UNAVAILABLE"
      ? "Magnificat 2026 opening schedule confirmation pending. Festival period is December 1 to 12, 2026 in Asia/Kolkata."
      : snapshot.phase === "LIVE"
        ? `Magnificat 2026 has started! Day ${snapshot.activeDayNumber ?? 1} of ${FESTIVAL_TOTAL_DAYS} is live now.`
        : snapshot.phase === "ENDED"
          ? "Magnificat 2026 festival archive is open."
          : `Countdown active toward ${snapshot.openingLabelIst ?? "December 1, 2026 IST"}.`;

  return (
    <section
      aria-labelledby="festival-countdown-heading"
      data-countdown-phase={snapshot.phase}
      data-config-status={snapshot.configStatus}
      data-animations-enabled={effectiveAnimationsEnabled ? "true" : "false"}
      className="magnificat-countdown-frame rounded-2xl border-2 border-[#C89D54] bg-[#FFFDF7] shadow-sm"
    >
      {/* Festive Deep Christmas Red Storybook Ribbon Header */}
      <div className="magnificat-countdown-ribbon rounded-t-[14px] border-b-2 border-[#C89D54] bg-[#7F1D1D] px-3.5 py-2.5 text-[#FDF8EE] sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="storybook-sans inline-flex items-center gap-1 rounded-full border border-[#D6B477] bg-[#54182F] px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#E8CEA0] uppercase sm:gap-1.5 sm:px-3 sm:py-1 sm:text-xs">
              <span aria-hidden="true" className="magnificat-countdown-star">
                ✦
              </span>
              Magnificat 2026 · Dec 1–12
            </span>
          </div>
          <span className="storybook-sans rounded-full border border-[#14532D] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold text-[#14532D] sm:px-3 sm:py-1 sm:text-xs">
            Asia/Kolkata (IST)
          </span>
        </div>

        <h2
          id="festival-countdown-heading"
          className="storybook-heading mt-1.5 text-base font-bold tracking-tight text-[#FFFDF7] sm:mt-2.5 sm:text-2xl"
        >
          {headline}
        </h2>
      </div>

      {/* Main Countdown / Live / Unavailable Storybook Plaque */}
      <div className="space-y-2.5 p-3 sm:space-y-4 sm:p-6">
        <StorybookHollyDivider />

        {/* Phase-change-only polite status announcement (no per-second screen-reader spam) */}
        <p className="visually-hidden" aria-live="polite" aria-atomic="true">
          {phaseAnnouncement}
        </p>

        {snapshot.phase === "BEFORE" && (
          <div className="magnificat-countdown-reveal space-y-2.5 sm:space-y-4">
            <dl
              aria-live="off"
              aria-label={`Remaining time until Magnificat 2026 begins: ${snapshot.days} days, ${snapshot.hours} hours, ${snapshot.minutes} minutes, and ${snapshot.seconds} seconds in Asia/Kolkata timezone`}
              className="storybook-sans grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4"
            >
              <CountdownUnitTile label="Days" value={snapshot.days} />
              <CountdownUnitTile label="Hours" value={snapshot.hours} />
              <CountdownUnitTile label="Minutes" value={snapshot.minutes} />
              <CountdownUnitTile label="Seconds" value={snapshot.seconds} />
            </dl>

            <div className="storybook-sans flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[#D6C5A7] bg-[#F8F0DF] px-3 py-2 text-[11px] text-[#3E242E] sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm">
              <p className="font-semibold text-[#7F1D1D]">
                Festival Dates: December 1–12, 2026 ({snapshot.startDateIst} to{" "}
                {snapshot.endDateIst})
              </p>
              <p className="font-medium text-[#1E3A5F]">
                {snapshot.openingTimeConfigured && snapshot.openingLabelIst
                  ? `Configured Opening: ${snapshot.openingLabelIst}`
                  : "Festival window starts Dec 1 IST (opening ceremony hour configurable)"}
              </p>
            </div>
          </div>
        )}

        {snapshot.phase === "LIVE" && (
          <div
            data-testid="countdown-live-state"
            className="magnificat-countdown-reveal rounded-xl border-2 border-[#14532D] bg-[#F0FDF4] p-5 text-center sm:p-6"
          >
            <p className="storybook-sans inline-flex rounded-full border border-[#14532D]/30 bg-white px-3 py-1 text-xs font-bold tracking-wider text-[#14532D] uppercase">
              Magnificat 2026 Has Started · Day {snapshot.activeDayNumber ?? 1} of{" "}
              {FESTIVAL_TOTAL_DAYS}
            </p>
            <h3 className="storybook-heading mt-3 text-2xl font-bold text-[#14532D] sm:text-3xl">
              {snapshot.liveHeadline || "Magnificat 2026 Is Live!"}
            </h3>
            <p className="storybook-sans storybook-prose mx-auto mt-2 max-w-xl text-sm text-[#1E293B]">
              The countdown is complete and our December 1–12 celebration is
              underway in Asia/Kolkata (IST). Explore today&apos;s featured events,
              itinerary timings, and approved festive photographs.
            </p>
            <div className="storybook-sans mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href="/events"
                className="inline-flex min-h-11 items-center rounded-md bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F3F22]"
              >
                Explore Live Events
              </Link>
              <Link
                href="/schedule"
                className="inline-flex min-h-11 items-center rounded-md border-2 border-[#7F1D1D] bg-white px-5 py-2.5 text-sm font-semibold text-[#7F1D1D] hover:bg-[#FEF2F2]"
              >
                View Daily Schedule
              </Link>
            </div>
          </div>
        )}

        {snapshot.phase === "ENDED" && (
          <div
            data-testid="countdown-ended-state"
            className="magnificat-countdown-reveal rounded-xl border-2 border-[#1E3A5F] bg-[#E6F0F7] p-5 text-center sm:p-6"
          >
            <p className="storybook-sans inline-flex rounded-full border border-[#1E3A5F]/30 bg-white px-3 py-1 text-xs font-bold tracking-wider text-[#1E3A5F] uppercase">
              Festival Concluded · Dec 1–12, 2026
            </p>
            <h3 className="storybook-heading mt-3 text-xl font-bold text-[#1E3A5F] sm:text-2xl">
              Thank You for Celebrating Magnificat 2026
            </h3>
            <p className="storybook-sans storybook-prose mx-auto mt-2 max-w-xl text-sm text-[#1E293B]">
              The 12-day festival window has closed in Asia/Kolkata (IST). Revisit
              published event chapters, public photographs, and Christmas memories below.
            </p>
            <div className="storybook-sans mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href="/gallery"
                className="inline-flex min-h-11 items-center rounded-md bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172C49]"
              >
                Browse Christmas Gallery
              </Link>
              <Link
                href="/events"
                className="inline-flex min-h-11 items-center rounded-md border-2 border-[#7F1D1D] bg-white px-5 py-2.5 text-sm font-semibold text-[#7F1D1D] hover:bg-[#FEF2F2]"
              >
                Revisit Festival Events
              </Link>
            </div>
          </div>
        )}

        {snapshot.phase === "UNAVAILABLE" && (
          <div
            data-testid="countdown-unavailable-state"
            className="magnificat-countdown-reveal rounded-xl border-2 border-[#C89D54] bg-[#F8F0DF] p-5 text-center sm:p-6"
          >
            <p className="storybook-sans inline-flex rounded-full border border-[#92400E]/40 bg-[#FEF3C7] px-3 py-1 text-xs font-bold tracking-wider text-[#78350F] uppercase">
              Awaiting Schedule Confirmation
            </p>
            <h3 className="storybook-heading mt-3 text-xl font-bold text-[#7F1D1D] sm:text-2xl">
              Opening Countdown Will Appear Soon
            </h3>
            <p className="storybook-sans storybook-prose mx-auto mt-2 max-w-xl text-sm text-[#3E242E]">
              Magnificat 2026 takes place December 1–12, 2026 (Asia/Kolkata). Once
              administrators confirm the official opening schedule configuration, the
              live timer will resume automatically.
            </p>
            <div className="storybook-sans mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href="/schedule"
                className="inline-flex min-h-11 items-center rounded-md bg-[#7F1D1D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#641515]"
              >
                View Schedule Updates
              </Link>
              <Link
                href="/events"
                className="inline-flex min-h-11 items-center rounded-md border-2 border-[#14532D] bg-white px-5 py-2.5 text-sm font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
              >
                Explore Events
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
