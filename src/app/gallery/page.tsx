import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChristmasGalleryTree } from "@/components/public/ChristmasGalleryTree";
import { SantaCompanion } from "@/components/public/StorybookArt";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { isTestEndpointsEnabled } from "@/lib/env";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import {
  listClubGalleryItems,
  listClubMemories,
} from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Club Photo Gallery",
};

export const dynamic = "force-dynamic";

export default async function ClubGalleryPage({
  searchParams,
}: {
  searchParams: Promise<{
    eventSlug?: string;
    category?: string;
    __loadingPreview?: string;
  }>;
}) {
  const auth = await getCurrentAuthContext().catch(() => null);
  if (!auth) {
    redirect("/login?next=/gallery");
  }

  if (!canAccessClubCommunityAndGallery(auth.user)) {
    return (
      <section
        role="alert"
        className="rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">
          Active organizing club membership or administrator privileges are required to view the Magnificat Photo Gallery.
        </p>
      </section>
    );
  }

  const sp = await searchParams;
  if (isTestEndpointsEnabled() && sp.__loadingPreview === "1") {
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  const eventSlug =
    sp.eventSlug && /^[a-z0-9-]+$/i.test(sp.eventSlug)
      ? sp.eventSlug
      : undefined;
  const category = sp.category?.trim() || undefined;

  const [items, memories] = await Promise.all([
    listClubGalleryItems(auth.user, { eventSlug, category }),
    listClubMemories(auth.user, 12),
  ]);

  const categories = Array.from(
    new Set(
      items
        .map((i) => i.category)
        .filter((c): c is string => Boolean(c && c.trim()))
    )
  );

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-[#D6B477] bg-[#FDF8EE] p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <p className="storybook-sans text-xs font-bold tracking-[0.2em] text-[#7A3E50] uppercase">
              Magnificat 2026 · Club Members Only
            </p>
            <h1 className="storybook-heading mt-1 text-3xl font-bold text-[#54182F]">
              Magnificat Club Photo Gallery
            </h1>
            <p className="storybook-sans storybook-prose mt-2 text-sm text-[#3E242E]">
              Browse the approved Christmas memory gallery, or add up to three photos to the separate member collection. Administrators can remove photos from either collection.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end">
            <SantaCompanion pose="ornament-hang" accentHex="#54182F" size="sm" />
            <Link href="/gallery/christmas-photos" className="inline-flex min-h-11 items-center rounded-lg bg-[#8E1B2D] px-4 py-2 text-sm font-bold text-white shadow transition hover:bg-[#6C1425]">
              Add your Christmas photos
            </Link>
          </div>
        </div>

        {(eventSlug || category || categories.length > 0) && (
          <nav
            aria-label="Gallery filters"
            className="storybook-sans mt-5 flex flex-wrap gap-2"
          >
            <Link
              href="/gallery"
              className={`inline-flex min-h-11 items-center rounded-md border px-3.5 text-xs font-semibold ${
                !eventSlug && !category
                  ? "border-[#54182F] bg-[#54182F] text-[#FDF8EE]"
                  : "border-[#D6B477] bg-white text-[#54182F] hover:bg-[#F7ECDC]"
              }`}
            >
              All Approved Photos
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat}
                href={`/gallery?category=${encodeURIComponent(cat)}`}
                className={`inline-flex min-h-11 items-center rounded-md border px-3.5 text-xs font-semibold ${
                  category === cat
                    ? "border-[#54182F] bg-[#54182F] text-[#E8CEA0]"
                    : "border-[#D6B477] bg-white text-[#54182F] hover:bg-[#F7ECDC]"
                }`}
              >
                {cat}
              </Link>
            ))}
            {eventSlug && (
              <span className="inline-flex min-h-11 items-center rounded-md border border-[#A66C78] bg-[#F7ECDC] px-3 text-xs font-medium text-[#54182F]">
                Event filter: {eventSlug}
              </span>
            )}
          </nav>
        )}
      </section>

      <ChristmasGalleryTree items={items} />

      {memories.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-[#D6B477] bg-[#F7ECDC] p-6 shadow-sm">
          <h2 className="storybook-heading text-2xl font-bold text-[#54182F]">
            Curated Campus Memories ({memories.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {memories.map((m) => (
              <article
                key={m.id}
                className="rounded-xl border border-[#D6B477]/70 bg-[#FDF8EE] p-4 shadow-sm"
              >
                <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#7A3E50]">
                  {m.yearOrTag || "Memory"}
                </p>
                <h3 className="storybook-heading mt-1 text-lg font-bold text-[#54182F]">
                  {m.title}
                </h3>
                <p className="storybook-sans storybook-prose mt-2 text-sm text-[#3E242E]">
                  {m.story}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
