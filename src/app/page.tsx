import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import {
  EventStoryCard,
  FestivalChapterSlotCard,
} from "@/components/public/EventStoryCard";
import { FestivalCountdown } from "@/components/public/FestivalCountdown";
import { InteractiveChristmasObjects } from "@/components/public/InteractiveChristmasObjects";
import { SantaCompanion } from "@/components/public/StorybookArt";
import { HomepageWishTreeSection } from "@/components/tree/HomepageWishTreeSection";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { FESTIVAL_EVENT_THEMES } from "@/lib/festival/themes";
import { formatIstDateTime } from "@/lib/format/date";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import { getPublicHomepageSnapshot } from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Santa's Christmas Journey (Dec 1–12, 2026)",
};

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let authUser: Parameters<typeof getPublicHomepageSnapshot>[0] = null;
  try {
    const auth = await getCurrentAuthContext();
    authUser = auth?.user ?? null;
  } catch {
    authUser = null;
  }

  const canAccessMemberSections = canAccessClubCommunityAndGallery(authUser);
  const snapshot = await getPublicHomepageSnapshot(authUser);

  return (
    <div className="space-y-8">
      {/* Primary Hero + Live Christmas Countdown Focal Stage */}
      <section className="storybook-paper grid gap-2.5 rounded-2xl border-2 border-[#C89D54] p-3 shadow-sm sm:gap-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="max-w-2xl space-y-1.5 sm:space-y-3 lg:col-start-1 lg:row-start-1">
          <p className="storybook-sans inline-flex rounded-full border border-[#9B1C1C] bg-[#FFF0EE] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9B1C1C] sm:px-3 sm:py-1 sm:text-xs">
            Magnificat 2026 · Dec 1–12 · Asia/Kolkata
          </p>
          <h1 className="storybook-heading text-2xl font-bold tracking-tight text-[#7F1D1D] sm:text-4xl">
            Santa&apos;s Christmas Journey
          </h1>
          <p className="storybook-sans storybook-prose text-xs leading-snug text-[#292524] sm:text-base sm:leading-relaxed">
            A day of music, memories and messages of hope — Student Welfare Office
            &amp; Christ Music Society, CHRIST Delhi NCR (Dec 1–12 · no login required).
          </p>
        </div>

        {/* Live IST Festival Countdown (Focal Centerpiece) */}
        <div className="lg:col-span-2">
          <FestivalCountdown
            key={`${snapshot.countdown.configStatus}:${snapshot.countdown.openingAtIso ?? "none"}`}
            initialSnapshot={snapshot.countdown}
          />
        </div>

        <div className="storybook-sans flex flex-wrap items-center justify-between gap-2.5 border-t border-[#D6C5A7] pt-3 sm:gap-3 sm:pt-4 lg:col-span-2">
          <div className="flex flex-wrap gap-2.5 sm:gap-3">
            <Link
              href="/events"
              className="inline-flex min-h-11 items-center rounded-md bg-[#9B1C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7F1D1D]"
            >
              Explore All Events
            </Link>
            <Link
              href="/schedule"
              className="inline-flex min-h-11 items-center rounded-md border-2 border-[#1E3A5F] bg-white px-4 py-2 text-sm font-semibold text-[#1E3A5F] hover:bg-[#F1F7FB]"
            >
              Schedule &amp; Archive
            </Link>
            {canAccessMemberSections && (
              <Link
                href="/gallery"
                className="inline-flex min-h-11 items-center rounded-md border-2 border-[#14532D] bg-white px-4 py-2 text-sm font-semibold text-[#14532D] hover:bg-[#F0FDF4]"
              >
                Club Gallery
              </Link>
            )}
            {authUser && (
              <Link
                href="/account"
                className="inline-flex min-h-11 items-center rounded-md border border-[#92400E] bg-[#FEF3C7] px-4 py-2 text-sm font-semibold text-[#78350F] hover:bg-[#FDE68A]"
              >
                My Session ({authUser.roles.join(", ")})
              </Link>
            )}
          </div>
          <p className="text-xs font-semibold text-[#78350F]">
            Open to all campus visitors · No login required
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 justify-self-center lg:col-start-2 lg:row-start-1">
          <SantaCompanion pose="sleigh-arrive" size="lg" />
          <span className="storybook-sans text-xs font-medium text-[#57534E]">
            2D Storybook Companion · Christmas 2026
          </span>
        </div>
      </section>

      {/* Optional Background Music Control (Never Autoplays) */}
      <BackgroundMusicControl config={snapshot.musicConfig} />

      {/* Interactive Christmas Objects + 7 Santa Animation States */}
      <InteractiveChristmasObjects />

      {/* Phase 5A: Feature-Flagged 2D Christmas Wish Tree */}
      <HomepageWishTreeSection
        treeHeroMode={snapshot.treeHeroMode}
        wishes={snapshot.treeWishes}
        treeWishError={snapshot.treeWishError}
        canSubmitWish={canAccessMemberSections}
      />

      {/* 12-Day Festival Journey Chapters (Real Events + Pending Admin Input Slots) */}
      <section className="storybook-chapter-grid space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="storybook-heading text-2xl font-bold text-[#7F1D1D]">
              Twelve Days of Magnificat (Dec 1–12)
            </h2>
            <p className="storybook-sans storybook-prose text-sm text-[#44403C]">
              Twelve distinct visual chapter identities. Days unlock on their midnight Asia/Kolkata date, with past days preserved in the archive.
            </p>
          </div>
          <Link
            href="/events"
            className="storybook-sans inline-flex min-h-11 items-center text-sm font-semibold text-[#1E3A5F] underline"
          >
            Open Events Directory
          </Link>
        </div>

        <div className="storybook-chapter-cards grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {snapshot.festivalDays.map((day, idx) => {
            const theme = FESTIVAL_EVENT_THEMES[idx % FESTIVAL_EVENT_THEMES.length]!;
            const matchedEvents = snapshot.events.filter(
              (ev) => ev.dayIst === day.dateIst
            );
            return (
              <FestivalChapterSlotCard
                key={day.dateIst}
                day={day}
                theme={theme}
                matchedEvents={matchedEvents}
              />
            );
          })}
        </div>
      </section>

      {/* Published Events Spotlight */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="storybook-heading text-2xl font-bold text-[#14532D]">
            Published Events
          </h2>
          <Link
            href="/events"
            className="storybook-sans inline-flex min-h-11 items-center text-sm font-semibold text-[#14532D] underline"
          >
            View all ({snapshot.events.length})
          </Link>
        </div>

        {snapshot.events.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-5 text-sm text-[#44403C]">
            No published public events are available yet. Administrators can publish events from the Admin Portal.
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {snapshot.events.slice(0, 6).map((ev, idx) => (
              <EventStoryCard key={ev.id} event={ev} index={idx} />
            ))}
          </div>
        )}
      </section>

      {/* Highlights, Public Announcements & Gallery Preview */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-[#D6C5A7] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="storybook-heading text-xl font-bold text-[#9B1C1C]">
              Public Announcements
            </h2>
            <Link
              href="/announcements"
              className="storybook-sans inline-flex min-h-11 items-center text-xs font-semibold text-[#9B1C1C] underline"
            >
              All announcements
            </Link>
          </div>

          {snapshot.announcements.length === 0 ? (
            <p className="storybook-sans text-sm text-[#44403C]">
              No public announcements published yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {snapshot.announcements.map((a) => (
                <li
                  key={a.id}
                  className="rounded-lg border border-[#E7DEC8] bg-[#FFFDF7] p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="storybook-sans rounded bg-[#FEF3C7] px-2 py-0.5 text-xs font-bold text-[#78350F]">
                      {a.pinned ? `Pinned · ${a.priority}` : a.priority}
                    </span>
                    <span className="storybook-sans text-xs text-[#57534E]">
                      {formatIstDateTime(a.publishAt ?? a.createdAt)}
                    </span>
                  </div>
                  <h3 className="storybook-heading mt-1.5 text-base font-bold text-[#1E1B18]">
                    {a.title}
                  </h3>
                  <p className="storybook-sans storybook-prose mt-1 text-sm text-[#44403C]">
                    {a.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {canAccessMemberSections && (
          <section className="space-y-4 rounded-2xl border border-[#D6C5A7] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="storybook-heading text-xl font-bold text-[#1E3A5F]">
                Club Photo Gallery
              </h2>
              <Link
                href="/gallery"
                className="storybook-sans inline-flex min-h-11 items-center text-xs font-semibold text-[#1E3A5F] underline"
              >
                Open full gallery
              </Link>
            </div>

            {snapshot.featuredGallery.length === 0 ? (
              <p className="storybook-sans text-sm text-[#44403C]">
                No approved gallery photos published yet. Gallery media is curated exclusively by Administrators for club members.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {snapshot.featuredGallery.slice(0, 4).map((item) => (
                  <figure
                    key={item.id}
                    className="overflow-hidden rounded-lg border border-[#D6C5A7] bg-[#FFFDF7]"
                  >
                    <Image
                      src={`/api/media/${item.mediaAssetId}`}
                      alt={item.altText}
                      width={480}
                      height={320}
                      unoptimized
                      loading="lazy"
                      className="h-32 w-full object-cover"
                    />
                    <figcaption className="storybook-sans p-2.5 text-xs">
                      <p className="font-semibold text-[#1E1B18]">{item.title}</p>
                      {item.event && (
                        <p className="text-[#57534E]">{item.event.title}</p>
                      )}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Published Content Highlights (plus Community Memories only for authorized members) */}
      {(snapshot.contentBlocks.length > 0 ||
        (canAccessMemberSections && snapshot.featuredMemories.length > 0)) && (
        <section className="storybook-paper space-y-4 rounded-2xl p-6 shadow-sm">
          <h2 className="storybook-heading text-2xl font-bold text-[#78350F]">
            {canAccessMemberSections && snapshot.featuredMemories.length > 0
              ? "Festival Highlights & Community Memories"
              : "Festival Highlights"}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {snapshot.contentBlocks.map((block) => (
              <article
                key={block.id}
                className="rounded-xl border border-[#D6C5A7] bg-white p-4"
              >
                <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#9B1C1C]">
                  {block.section}
                </p>
                <h3 className="storybook-heading mt-1 text-lg font-bold text-[#1E1B18]">
                  {block.title}
                </h3>
                {block.subtitle && (
                  <p className="storybook-sans text-xs font-medium text-[#57534E]">
                    {block.subtitle}
                  </p>
                )}
                {block.body && (
                  <p className="storybook-sans storybook-prose mt-2 text-sm text-[#292524]">
                    {block.body}
                  </p>
                )}
              </article>
            ))}
            {canAccessMemberSections &&
              snapshot.featuredMemories.map((mem) => (
                <article
                  key={mem.id}
                  className="rounded-xl border border-[#D6C5A7] bg-white p-4"
                >
                  <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#14532D]">
                    Community Memory{mem.yearOrTag ? ` · ${mem.yearOrTag}` : ""}
                  </p>
                  <h3 className="storybook-heading mt-1 text-lg font-bold text-[#1E1B18]">
                    {mem.title}
                  </h3>
                  <p className="storybook-sans storybook-prose mt-2 text-sm text-[#292524]">
                    {mem.story}
                  </p>
                </article>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
