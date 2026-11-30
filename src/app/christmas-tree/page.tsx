import type { Metadata } from "next";
import Link from "next/link";
import { HomepageWishTreeSection } from "@/components/tree/HomepageWishTreeSection";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { logger } from "@/lib/logging/logger";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import type { PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";
import { getPublicTreeWishes } from "@/server/services/tree-wish.service";

export const metadata: Metadata = {
  title: "Our Christmas Tree",
  description:
    "Explore the interactive Magnificat 2026 Christmas Wish Tree — 150 permanent ornament slots celebrating fellowship, music, and hope.",
};

export const dynamic = "force-dynamic";

export default async function ChristmasTreePage() {
  let authUser: Parameters<typeof canAccessClubCommunityAndGallery>[0] = null;
  try {
    const auth = await getCurrentAuthContext();
    authUser = auth?.user ?? null;
  } catch {
    authUser = null;
  }

  const canSubmitWish = canAccessClubCommunityAndGallery(authUser);

  let wishes: PublicTreeWishDto[] = [];
  let treeWishError = false;
  try {
    wishes = await getPublicTreeWishes();
  } catch (err) {
    logger.warn("Unable to load public tree wishes for /christmas-tree", {
      route: "/christmas-tree",
      error: err,
    });
    wishes = [];
    treeWishError = true;
  }

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-2xl border-2 border-[#C89D54] bg-gradient-to-br from-[#3B0F20] via-[#4C1D4B] to-[#2B151D] px-5 py-6 text-[#FDF8EE] shadow-md sm:px-8 sm:py-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <p className="storybook-sans inline-flex rounded-full border border-[#D6B477]/70 bg-[#2B151D]/70 px-3 py-0.5 text-[11px] font-bold uppercase tracking-widest text-[#E8CEA0]">
              Magnificat 2026 · Interactive Keepsake
            </p>
            <h1 className="storybook-heading text-3xl font-bold tracking-tight text-[#FDF8EE] sm:text-4xl">
              Our Christmas Tree
            </h1>
            <p className="storybook-sans text-sm text-[#E8CEA0] sm:text-base">
              150 wishes. One Christmas. Together.
            </p>
          </div>

          <div className="storybook-sans flex flex-wrap items-center gap-2.5">
            <Link
              href="/events"
              className="inline-flex min-h-11 items-center rounded-xl border border-[#D6B477]/60 bg-[#2B151D]/70 px-4 py-2 text-xs font-semibold text-[#FDF8EE] hover:bg-[#54182F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0] sm:text-sm"
            >
              Festival Events
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl border border-[#D6B477]/40 bg-transparent px-4 py-2 text-xs font-semibold text-[#E8CEA0] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0] sm:text-sm"
            >
              Back to Overview
            </Link>
          </div>
        </div>
      </header>

      <HomepageWishTreeSection
        treeHeroMode="3d"
        variant="dedicated"
        wishes={wishes}
        treeWishError={treeWishError}
        canSubmitWish={canSubmitWish}
      />

      <footer className="storybook-sans rounded-xl border border-[#D6C5A7] bg-[#FFFDF8] px-4 py-3 text-xs text-[#57534E] sm:px-6 sm:text-sm">
        Each glowing ornament marks a published Magnificat 2026 wish in its
        permanent slot. Drag to orbit or zoom in 3D, or switch to{" "}
        <span className="font-semibold text-[#54182F]">2D Tree</span> /{" "}
        <span className="font-semibold text-[#54182F]">Semantic List</span> for
        full keyboard navigation.
      </footer>
    </div>
  );
}
