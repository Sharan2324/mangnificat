import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TreeFallback2D } from "@/components/tree/TreeFallback2D";
import { TreeWishSubmissionCard } from "@/components/tree/TreeWishSubmissionCard";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import {
  getMyWishStatus,
  getPublicTreeWishes,
} from "@/server/services/tree-wish.service";

export const metadata: Metadata = {
  title: "Christmas Tree Wishes",
};

export const dynamic = "force-dynamic";

export default async function TreeWishesPage() {
  const auth = await getCurrentAuthContext().catch(() => null);
  if (!auth) {
    redirect("/login?next=/tree-wishes");
  }

  if (!canAccessClubCommunityAndGallery(auth.user)) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-3xl rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">
          Active organizing club membership or administrator privileges are
          required to access the Magnificat Christmas Tree Wishes experience.
        </p>
      </section>
    );
  }

  const [myStatus, publicWishes] = await Promise.all([
    getMyWishStatus(auth.user),
    getPublicTreeWishes(),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#6b1d3a]">
          Magnificat 2026 • Club Community
        </p>
        <h1 className="text-2xl font-bold text-[#2b151d] sm:text-3xl">
          Christmas Tree Wishes
        </h1>
        <p className="text-sm text-[#4a2634]">
          Place your permanent ornament on the Magnificat tree and read wishes
          shared by organizing-club members.
        </p>
      </header>

      <TreeWishSubmissionCard userId={auth.user.id} initialStatus={myStatus} />

      <TreeFallback2D
        wishes={publicWishes}
        highlightWishId={myStatus.wish?.id ?? null}
      />
    </div>
  );
}
