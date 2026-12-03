import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChristmasMemberPhotos } from "@/components/public/ChristmasMemberPhotos";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { CHRISTMAS_MEMBER_PHOTO_LIMIT } from "@/lib/festival/christmas-member-photos";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import {
  getChristmasMemberPhotoCount,
  listChristmasMemberPhotos,
} from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Christmas Photo Collection",
};

export const dynamic = "force-dynamic";

export default async function ChristmasMemberPhotosPage() {
  const auth = await getCurrentAuthContext().catch(() => null);
  if (!auth) redirect("/login?next=/gallery/christmas-photos");
  if (!canAccessClubCommunityAndGallery(auth.user)) {
    return (
      <section role="alert" className="rounded-xl border border-red-300 bg-red-50 p-6 text-red-950">
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">Active organizing club membership or administrator privileges are required to view this photo collection.</p>
      </section>
    );
  }

  const [items, count] = await Promise.all([
    listChristmasMemberPhotos(auth.user),
    getChristmasMemberPhotoCount(auth.user),
  ]);
  return (
    <div className="space-y-5">
      <Link href="/gallery" className="inline-flex min-h-10 items-center rounded-full border border-[#D6B477] bg-[#FDF8EE]/90 px-4 text-sm font-semibold text-[#54182F] shadow-sm hover:bg-white">
        ← Back to the Gallery
      </Link>
      <ChristmasMemberPhotos initialItems={items} initialCount={count} limit={CHRISTMAS_MEMBER_PHOTO_LIMIT} />
    </div>
  );
}
