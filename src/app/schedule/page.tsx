import type { Metadata } from "next";
import Link from "next/link";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import { SantaCompanion } from "@/components/public/StorybookArt";
import { getFestivalDays } from "@/lib/festival/days";
import {
  getPublicFestivalDates,
  getPublicMusicConfig,
  listPublicScheduleItems,
} from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Daily Schedule & Archive",
};

export const dynamic = "force-dynamic";

export default async function PublicSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string }>;
}) {
  const sp = await searchParams;
  const selectedDay =
    sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined;

  const [festivalDates, scheduleItems, musicConfig] = await Promise.all([
    getPublicFestivalDates(),
    listPublicScheduleItems({ day: selectedDay }),
    getPublicMusicConfig(),
  ]);

  const days = getFestivalDays(
    new Date(),
    festivalDates.startDate,
    festivalDates.endDate
  );

  return (
    <div className="space-y-8">
      <section className="storybook-paper rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="storybook-heading text-3xl font-bold text-[#7F1D1D]">
              Festival Daily Schedule &amp; Archive
            </h1>
            <p className="storybook-sans storybook-prose mt-2 text-sm text-[#292524]">
              Published itinerary slots across December 1–12, 2026 in Asia/Kolkata (IST). Past festival days remain browsable in the archive throughout the festival.
            </p>
          </div>
          <SantaCompanion pose="compass-point" size="sm" />
        </div>

        <nav
          aria-label="Filter schedule by December 2026 day"
          className="storybook-sans mt-5 flex flex-wrap gap-2"
        >
          <Link
            href="/schedule"
            className={`inline-flex min-h-11 items-center rounded-md border px-3 text-xs font-semibold ${
              !selectedDay
                ? "border-[#9B1C1C] bg-[#9B1C1C] text-white"
                : "border-[#D6C5A7] bg-white text-[#1E1B18] hover:bg-[#FFF8F0]"
            }`}
          >
            All 12 Days
          </Link>
          {days.map((day) => {
            const active = selectedDay === day.dateIst;
            return (
              <Link
                key={day.dateIst}
                href={`/schedule?day=${day.dateIst}`}
                className={`inline-flex min-h-11 items-center rounded-md border px-3 text-xs font-semibold ${
                  active
                    ? "border-[#14532D] bg-[#14532D] text-white"
                    : "border-[#D6C5A7] bg-white text-[#1E1B18] hover:bg-[#F4FAF6]"
                }`}
              >
                {day.shortLabel}
                {day.isArchive ? " (Archive)" : day.isToday ? " (Today)" : ""}
              </Link>
            );
          })}
        </nav>
      </section>

      <BackgroundMusicControl config={musicConfig} />

      <section className="space-y-4">
        <h2 className="storybook-heading text-2xl font-bold text-[#1E3A5F]">
          {selectedDay
            ? `Published Slots for ${selectedDay} IST (${scheduleItems.length})`
            : `All Published Slots (${scheduleItems.length})`}
        </h2>

        {scheduleItems.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-5 text-sm text-[#44403C]">
            No published schedule slots are available for this date yet. Slots appear here once published by an Administrator.
          </p>
        ) : (
          <ul className="space-y-3">
            {scheduleItems.map((slot) => (
              <li
                key={slot.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#D6C5A7] bg-white p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="storybook-sans flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-[#F8F0DF] px-2.5 py-0.5 font-bold text-[#78350F]">
                      {slot.dayIst} · {slot.startTime}–{slot.endTime} IST
                    </span>
                    {slot.isPastDay && (
                      <span className="rounded border border-[#A8A29E] px-2 py-0.5 font-medium text-[#44403C]">
                        Archived Day
                      </span>
                    )}
                    {slot.track && (
                      <span className="rounded bg-[#E6F0F7] px-2 py-0.5 font-semibold text-[#1E3A5F]">
                        {slot.track}
                      </span>
                    )}
                  </div>
                  <h3 className="storybook-heading text-lg font-bold text-[#1E1B18]">
                    {slot.title}
                  </h3>
                  {slot.description && (
                    <p className="storybook-sans storybook-prose text-sm text-[#44403C]">
                      {slot.description}
                    </p>
                  )}
                </div>

                <div className="storybook-sans flex flex-col items-start gap-2 sm:items-end">
                  <span className="text-xs font-medium text-[#44403C]">
                    Venue: {slot.venue || "TBA"}
                  </span>
                  {slot.event && (
                    <Link
                      href={`/events/${slot.event.slug}`}
                      className="inline-flex min-h-11 items-center rounded-md border border-[#9B1C1C] px-3 text-xs font-semibold text-[#9B1C1C] hover:bg-[#FFF0EE]"
                    >
                      {slot.event.title}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
