"use client";

import { useEffect, useState } from "react";
import type { CountdownSnapshot } from "@/lib/festival/days";
import { getCountdownSnapshot } from "@/lib/festival/days";

export function FestivalCountdown({
  initialSnapshot,
}: {
  initialSnapshot: CountdownSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(initialSnapshot);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSnapshot(
        getCountdownSnapshot(
          new Date(),
          initialSnapshot.startDateIst,
          initialSnapshot.endDateIst
        )
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [initialSnapshot.startDateIst, initialSnapshot.endDateIst]);

  const headline =
    snapshot.phase === "BEFORE"
      ? `Countdown to Magnificate Opening Night (${snapshot.startDateIst} · IST)`
      : snapshot.phase === "LIVE"
        ? `Festival Live Now — Day ${snapshot.activeDayNumber ?? 1} of 12 (${snapshot.currentIstDate} IST)`
        : `Magnificate 2026 Archive (${snapshot.startDateIst} – ${snapshot.endDateIst} IST)`;

  return (
    <section
      aria-labelledby="festival-countdown-heading"
      className="rounded-xl border-2 border-[#B45309] bg-[#FFFDF7] p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="festival-countdown-heading"
          className="storybook-heading text-lg font-bold text-[#7F1D1D]"
        >
          {headline}
        </h2>
        <span className="storybook-sans rounded-full border border-[#C89D54] bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#78350F]">
          Asia/Kolkata (IST)
        </span>
      </div>

      <dl className="storybook-sans mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Days", value: snapshot.days },
          { label: "Hours", value: snapshot.hours },
          { label: "Minutes", value: snapshot.minutes },
          { label: "Seconds", value: snapshot.seconds },
        ].map((unit) => (
          <div
            key={unit.label}
            className="flex flex-col items-center rounded-lg border border-[#D6C5A7] bg-[#F8F0DF] px-3 py-3 text-center"
          >
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              {unit.label}
            </dt>
            <dd className="storybook-heading mt-1 text-3xl font-bold tabular-nums text-[#9B1C1C]">
              {String(unit.value).padStart(2, "0")}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
