import type { Metadata } from "next";
import Link from "next/link";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import {
  EventStoryCard,
  FestivalChapterSlotCard,
} from "@/components/public/EventStoryCard";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { getFestivalDays } from "@/lib/festival/days";
import { FESTIVAL_EVENT_THEMES } from "@/lib/festival/themes";
import {
  getPublicFestivalDates,
  getPublicMusicConfig,
  listPublicEventsDirectory,
} from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Events Directory",
};

export const dynamic = "force-dynamic";

export default async function EventsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const dayFilter =
    sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : undefined;
  const scopeFilter =
    sp.scope === "upcoming" || sp.scope === "archive" ? sp.scope : "all";

  let authUser: Parameters<typeof listPublicEventsDirectory>[0] = null;
  try {
    const auth = await getCurrentAuthContext();
    authUser = auth?.user ?? null;
  } catch {
    authUser = null;
  }

  const [festivalDates, events, allEvents, musicConfig] = await Promise.all([
    getPublicFestivalDates(),
    listPublicEventsDirectory(authUser, {
      day: dayFilter,
      scope: scopeFilter,
    }),
    listPublicEventsDirectory(authUser, { scope: "all" }),
    getPublicMusicConfig(),
  ]);

  const festivalDays = getFestivalDays(
    new Date(),
    festivalDates.startDate,
    festivalDates.endDate
  );

  return (
    <div className="space-y-8">
      <section className="storybook-paper rounded-2xl p-6 shadow-sm">
        <h1 className="storybook-heading text-3xl font-bold text-[#7F1D1D]">
          Festival Events Directory
        </h1>
        <p className="storybook-sans storybook-prose mt-2 text-sm text-[#292524]">
          Browse all published public events across Magnificate&apos;s twelve December 2026 storybook chapters. Each chapter carries its own illustrated identity while reusing shared live schedule, venue, and registration rules.
        </p>

        <nav
          aria-label="Filter events by status or festival day"
          className="storybook-sans mt-5 flex flex-wrap gap-2"
        >
          {[
            { label: "All Events", href: "/events", active: !dayFilter && scopeFilter === "all" },
            { label: "Upcoming", href: "/events?scope=upcoming", active: scopeFilter === "upcoming" },
            { label: "Past / Archive", href: "/events?scope=archive", active: scopeFilter === "archive" },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              className={`inline-flex min-h-11 items-center rounded-md border px-3.5 text-xs font-semibold ${
                tab.active
                  ? "border-[#9B1C1C] bg-[#9B1C1C] text-white"
                  : "border-[#D6C5A7] bg-white text-[#1E1B18] hover:bg-[#FFF8F0]"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        <div className="storybook-sans mt-3 flex flex-wrap gap-1.5">
          {festivalDays.map((day) => {
            const active = dayFilter === day.dateIst;
            return (
              <Link
                key={day.dateIst}
                href={`/events?day=${day.dateIst}`}
                className={`inline-flex min-h-11 items-center rounded border px-2.5 text-xs font-medium ${
                  active
                    ? "border-[#14532D] bg-[#14532D] text-white"
                    : "border-[#D6C5A7] bg-white text-[#292524] hover:bg-[#F4FAF6]"
                }`}
              >
                {day.shortLabel}
              </Link>
            );
          })}
        </div>
      </section>

      <BackgroundMusicControl config={musicConfig} />

      <section className="space-y-4">
        <h2 className="storybook-heading text-2xl font-bold text-[#14532D]">
          Matching Published Events ({events.length})
        </h2>
        {events.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-5 text-sm text-[#44403C]">
            No published events match this filter yet. Events appear here once created and published by an Administrator.
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev, idx) => (
              <EventStoryCard key={ev.id} event={ev} index={idx} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="storybook-heading text-2xl font-bold text-[#1E3A5F]">
          12 Festival Chapter Themes (Dec 1–12, 2026)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {festivalDays.map((day, idx) => {
            const theme = FESTIVAL_EVENT_THEMES[idx % FESTIVAL_EVENT_THEMES.length]!;
            const matched = allEvents.filter((ev) => ev.dayIst === day.dateIst);
            return (
              <FestivalChapterSlotCard
                key={day.dateIst}
                day={day}
                theme={theme}
                matchedEvents={matched}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
