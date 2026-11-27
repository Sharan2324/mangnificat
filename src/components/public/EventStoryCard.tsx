import Image from "next/image";
import Link from "next/link";
import type { FestivalDayInfo } from "@/lib/festival/days";
import {
  type EventVisualTheme,
  resolveEventTheme,
} from "@/lib/festival/themes";
import { formatIstDateTime } from "@/lib/format/date";
import { EventThemeIllustration } from "./StorybookArt";

export interface PublicEventCardData {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  category: string | null;
  venue: string | null;
  startsAt: Date | string;
  endsAt: Date | string;
  capacity: number | null;
  teamSizeMin: number;
  teamSizeMax: number;
  publicationStatus: string;
  visibility: string;
  metadata?: unknown;
  bannerMediaId: string | null;
  dayIst: string;
  isPast: boolean;
}

export function EventStoryCard({
  event,
  themeOverride,
  index = 0,
}: {
  event: PublicEventCardData;
  themeOverride?: EventVisualTheme;
  index?: number;
}) {
  const theme = themeOverride ?? resolveEventTheme(event, index);

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border-2 p-5 shadow-sm transition-shadow hover:shadow-md ${theme.surfaceClass} ${theme.borderClass}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span
              className={`storybook-sans inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badgeClass}`}
            >
              {theme.chapterLabel}
              {event.category ? ` · ${event.category}` : ""}
            </span>
            {event.isPast && (
              <span className="storybook-sans ml-2 inline-block rounded-full border border-[#78716C] bg-white px-2 py-0.5 text-xs font-medium text-[#44403C]">
                Archive
              </span>
            )}
          </div>
          <EventThemeIllustration
            motif={theme.motif}
            primaryHex={theme.primaryAccentHex}
            secondaryHex={theme.secondaryAccentHex}
          />
        </div>

        <h3 className={`storybook-heading mt-3 text-xl font-bold ${theme.accentTextClass}`}>
          {event.title}
        </h3>
        {event.subtitle && (
          <p className="storybook-sans mt-0.5 text-sm font-medium text-[#44403C]">
            {event.subtitle}
          </p>
        )}
        <p className="storybook-sans storybook-prose mt-2 line-clamp-3 text-sm text-[#292524]">
          {event.description}
        </p>

        {event.bannerMediaId && (
          <div className="mt-3 overflow-hidden rounded-lg border border-[#D6C5A7] bg-white">
            <Image
              src={`/api/media/${event.bannerMediaId}`}
              alt={event.title}
              width={640}
              height={320}
              unoptimized
              loading="lazy"
              className="h-40 w-full object-cover"
            />
          </div>
        )}
      </div>

      <div className="storybook-sans mt-4 space-y-3 border-t border-black/10 pt-3">
        <dl className="grid gap-1 text-xs text-[#44403C]">
          <div>
            <dt className="inline font-semibold">When: </dt>
            <dd className="inline">{formatIstDateTime(event.startsAt)}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">Venue: </dt>
            <dd className="inline">{event.venue || "Venue pending announcement"}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">Participation: </dt>
            <dd className="inline">
              {event.teamSizeMax > 1
                ? `Teams of ${event.teamSizeMin}–${event.teamSizeMax}`
                : "Individual entry"}
              {event.capacity !== null ? ` · Cap ${event.capacity}` : ""}
            </dd>
          </div>
        </dl>

        <Link
          href={`/events/${event.slug}`}
          className={`inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 py-2 text-sm font-semibold ${theme.buttonClass}`}
        >
          Open Chapter Story &amp; Details
        </Link>
      </div>
    </article>
  );
}

export function FestivalChapterSlotCard({
  day,
  theme,
  matchedEvents,
}: {
  day: FestivalDayInfo;
  theme: EventVisualTheme;
  matchedEvents: PublicEventCardData[];
}) {
  const statusLabel = day.isToday
    ? "Today (IST)"
    : day.isArchive
      ? "Past Day Archive"
      : day.isReleased
        ? "Unlocked"
        : `Unlocks ${day.shortLabel} · 00:00 IST`;

  return (
    <article
      className={`flex flex-col justify-between rounded-xl border-2 p-4 shadow-sm ${theme.surfaceClass} ${theme.borderClass}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <span
              className={`storybook-sans inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.badgeClass}`}
            >
              Day {day.dayNumber} · {day.shortLabel}
            </span>
            <p className="storybook-sans mt-1 text-xs font-medium text-[#44403C]">
              {statusLabel}
            </p>
          </div>
          <EventThemeIllustration
            motif={theme.motif}
            primaryHex={theme.primaryAccentHex}
            secondaryHex={theme.secondaryAccentHex}
          />
        </div>

        {matchedEvents.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {matchedEvents.map((ev) => (
              <li key={ev.id} className="rounded-lg border border-black/10 bg-white/85 p-2.5">
                <Link
                  href={`/events/${ev.slug}`}
                  className={`storybook-heading inline-flex min-h-11 items-center text-base font-bold underline ${theme.accentTextClass}`}
                >
                  {ev.title}
                </Link>
                <p className="storybook-sans text-xs text-[#44403C]">
                  {ev.venue || "Venue TBA"}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="storybook-sans storybook-prose mt-3 rounded-lg border border-dashed border-[#A8A29E] bg-white/75 p-3 text-xs text-[#44403C]">
            Event title, venue, and program details for {day.shortLabel} are awaiting Admin publication.
          </p>
        )}
      </div>

      <div className="mt-3 pt-2">
        <Link
          href={`/schedule?day=${day.dateIst}`}
          className="storybook-sans inline-flex min-h-11 items-center text-xs font-semibold text-[#1E3A5F] underline hover:text-[#9B1C1C]"
        >
          View {day.shortLabel} schedule
        </Link>
      </div>
    </article>
  );
}
