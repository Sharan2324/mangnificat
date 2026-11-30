import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import {
  EventThemeIllustration,
  SantaCompanion,
} from "@/components/public/StorybookArt";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { NotFoundError } from "@/lib/errors/app-error";
import { resolveEventTheme } from "@/lib/festival/themes";
import { formatIstDate, formatIstDateTime } from "@/lib/format/date";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import {
  getPublicEventBySlug,
  getPublicMusicConfig,
} from "@/server/services/public-site.service";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: slug
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" "),
  };
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let authUser: Parameters<typeof getPublicEventBySlug>[0] = null;
  try {
    const auth = await getCurrentAuthContext();
    authUser = auth?.user ?? null;
  } catch {
    authUser = null;
  }

  let event: Awaited<ReturnType<typeof getPublicEventBySlug>>;
  try {
    event = await getPublicEventBySlug(authUser, slug);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const [musicConfig] = await Promise.all([getPublicMusicConfig()]);
  const theme = resolveEventTheme(event);
  const canAccessMemberGallery = canAccessClubCommunityAndGallery(authUser);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/events"
          className="storybook-sans inline-flex min-h-11 items-center text-sm font-semibold text-[#1E3A5F] underline hover:text-[#9B1C1C]"
        >
          &larr; Back to Events Directory
        </Link>
      </div>

      {/* Themed Storybook Event Hero */}
      <article
        className={`rounded-2xl border-2 p-6 shadow-sm sm:p-8 ${theme.surfaceClass} ${theme.borderClass}`}
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`storybook-sans rounded-full px-3 py-1 text-xs font-bold ${theme.badgeClass}`}
              >
                {theme.chapterLabel}
              </span>
              {event.category && (
                <span className="storybook-sans rounded-full border border-[#D6C5A7] bg-white px-3 py-1 text-xs font-semibold text-[#292524]">
                  {event.category}
                </span>
              )}
              <span className="storybook-sans rounded-full border border-[#D6C5A7] bg-white px-3 py-1 text-xs font-medium text-[#44403C]">
                {event.visibility}
              </span>
            </div>

            <h1 className={`storybook-heading text-3xl font-bold ${theme.accentTextClass} sm:text-4xl`}>
              {event.title}
            </h1>
            {event.subtitle && (
              <p className="storybook-sans text-lg font-medium text-[#44403C]">
                {event.subtitle}
              </p>
            )}
            <p className="storybook-sans storybook-prose text-base leading-relaxed text-[#1E1B18]">
              {event.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 self-start lg:self-center">
            <EventThemeIllustration
              motif={theme.motif}
              primaryHex={theme.primaryAccentHex}
              secondaryHex={theme.secondaryAccentHex}
            />
            <SantaCompanion pose={theme.santaPose} accentHex={theme.primaryAccentHex} />
          </div>
        </div>

        {event.bannerMediaId && (
          <div className="mt-6 overflow-hidden rounded-xl border border-[#D6C5A7] bg-white">
            <Image
              src={`/api/media/${event.bannerMediaId}`}
              alt={event.title}
              width={1200}
              height={520}
              unoptimized
              loading="eager"
              fetchPriority="high"
              className="h-auto max-h-96 w-full object-cover"
            />
          </div>
        )}

        <dl className="storybook-sans mt-6 grid gap-4 rounded-xl border border-black/10 bg-white/90 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Schedule (IST)
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[#1E1B18]">
              {formatIstDateTime(event.startsAt)}
            </dd>
            <dd className="text-xs text-[#44403C]">
              Ends {formatIstDateTime(event.endsAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Venue
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[#1E1B18]">
              {event.venue || "Venue pending announcement"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Participation Format
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[#1E1B18]">
              {event.teamSizeMax > 1
                ? `Team (${event.teamSizeMin}–${event.teamSizeMax} members)`
                : "Individual"}
            </dd>
            <dd className="text-xs text-[#44403C]">
              {event.capacity !== null ? `Capacity: ${event.capacity}` : "Open capacity"}
              {event.requiresApproval ? " · Approval required" : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Registration Window
            </dt>
            <dd className="mt-1 text-xs text-[#1E1B18]">
              {event.registrationOpensAt
                ? `Opens ${formatIstDateTime(event.registrationOpensAt)}`
                : "Open immediately once published"}
            </dd>
            {event.registrationClosesAt && (
              <dd className="text-xs text-[#44403C]">
                Closes {formatIstDateTime(event.registrationClosesAt)}
              </dd>
            )}
          </div>
        </dl>
      </article>

      <BackgroundMusicControl config={musicConfig} />

      {/* Event Schedule Slots */}
      <section className="rounded-2xl border border-[#D6C5A7] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="storybook-heading text-2xl font-bold text-[#7F1D1D]">
            Published Event Schedule
          </h2>
          <Link
            href={`/schedule?day=${event.dayIst}`}
            className="storybook-sans inline-flex min-h-11 items-center text-xs font-semibold text-[#1E3A5F] underline"
          >
            View full {event.dayIst} schedule
          </Link>
        </div>

        {event.scheduleItems.length === 0 ? (
          <p className="storybook-sans mt-3 text-sm text-[#44403C]">
            Detailed schedule time slots for this event have not been published yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {event.scheduleItems.map((slot) => (
              <li
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E7DEC8] bg-[#FFFDF7] p-4"
              >
                <div>
                  <p className="storybook-sans text-xs font-bold text-[#9B1C1C]">
                    {formatIstDate(slot.dayDate)} · {slot.startTime}–{slot.endTime} IST
                    {slot.track ? ` · ${slot.track}` : ""}
                  </p>
                  <p className="storybook-heading mt-0.5 text-base font-bold text-[#1E1B18]">
                    {slot.title}
                  </p>
                  {slot.description && (
                    <p className="storybook-sans mt-1 text-sm text-[#44403C]">
                      {slot.description}
                    </p>
                  )}
                </div>
                <span className="storybook-sans rounded bg-[#F8F0DF] px-3 py-1 text-xs font-medium text-[#44403C]">
                  {slot.venue || event.venue || "Venue TBA"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Event Gallery Moments (Club Members Only) */}
      {canAccessMemberGallery && (
        <section className="rounded-2xl border border-[#D6C5A7] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="storybook-heading text-2xl font-bold text-[#14532D]">
              Event Gallery Moments
            </h2>
            <Link
              href={`/gallery?eventSlug=${encodeURIComponent(event.slug)}`}
              className="storybook-sans inline-flex min-h-11 items-center text-xs font-semibold text-[#14532D] underline"
            >
              View in Club Gallery
            </Link>
          </div>

          {event.galleryItems.length === 0 ? (
            <p className="storybook-sans mt-3 text-sm text-[#44403C]">
              No approved gallery photos have been linked to this event yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {event.galleryItems.map((photo) => (
                <figure
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-[#D6C5A7] bg-[#FFFDF7]"
                >
                  <Image
                    src={`/api/media/${photo.mediaAssetId}`}
                    alt={photo.mediaAsset.altText ?? photo.title}
                    width={640}
                    height={420}
                    unoptimized
                    loading="lazy"
                    className="h-48 w-full object-cover"
                  />
                  <figcaption className="storybook-sans p-3">
                    <p className="text-sm font-bold text-[#1E1B18]">{photo.title}</p>
                    {photo.caption && (
                      <p className="mt-1 text-xs text-[#44403C]">{photo.caption}</p>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
