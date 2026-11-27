import type { Metadata } from "next";
import { BackgroundMusicControl } from "@/components/public/BackgroundMusicControl";
import { SantaCompanion } from "@/components/public/StorybookArt";
import { formatIstDateTime } from "@/lib/format/date";
import {
  getPublicFestivalDates,
  getPublicMusicConfig,
  listPublicAnnouncements,
  listPublicContentBlocks,
} from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Announcements & Highlights",
};

export const dynamic = "force-dynamic";

export default async function PublicAnnouncementsPage() {
  const dates = await getPublicFestivalDates();
  const [announcements, contentBlocks, musicConfig] = await Promise.all([
    listPublicAnnouncements(),
    listPublicContentBlocks(new Date(), dates.startDate),
    getPublicMusicConfig(),
  ]);

  return (
    <div className="space-y-8">
      <section className="storybook-paper rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="storybook-heading text-3xl font-bold text-[#7F1D1D]">
              Public Announcements &amp; Highlights
            </h1>
            <p className="storybook-sans storybook-prose mt-2 text-sm text-[#292524]">
              Official campus-wide public announcements, highlights, and unlocked daily chapter blocks. Internal club-only notices remain strictly private.
            </p>
          </div>
          <SantaCompanion pose="mailbox-peek" size="sm" />
        </div>
      </section>

      <BackgroundMusicControl config={musicConfig} />

      <section className="space-y-4">
        <h2 className="storybook-heading text-2xl font-bold text-[#9B1C1C]">
          Official Public Notices ({announcements.length})
        </h2>

        {announcements.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-5 text-sm text-[#44403C]">
            No active public announcements right now.
          </p>
        ) : (
          <ul className="space-y-4">
            {announcements.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[#D6C5A7] bg-white p-5 shadow-sm"
              >
                <div className="storybook-sans flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 font-bold text-[#78350F]">
                    {item.pinned ? `Pinned · ${item.priority}` : item.priority}
                  </span>
                  <span className="text-[#57534E]">
                    Published {formatIstDateTime(item.publishAt ?? item.createdAt)}
                  </span>
                </div>
                <h3 className="storybook-heading mt-2 text-xl font-bold text-[#1E1B18]">
                  {item.title}
                </h3>
                <p className="storybook-sans storybook-prose mt-2 whitespace-pre-line text-sm text-[#292524]">
                  {item.body}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="highlights" className="space-y-4">
        <h2 className="storybook-heading text-2xl font-bold text-[#14532D]">
          Published Event Highlights &amp; Content Blocks ({contentBlocks.length})
        </h2>

        {contentBlocks.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-5 text-sm text-[#44403C]">
            No public highlight blocks have been published yet.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {contentBlocks.map((block) => (
              <article
                key={block.id}
                className="rounded-xl border border-[#D6C5A7] bg-white p-5 shadow-sm"
              >
                <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#14532D]">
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
          </div>
        )}
      </section>
    </div>
  );
}
