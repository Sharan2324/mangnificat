import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CommunityBoardClient } from "@/components/community/CommunityBoardClient";
import { getCurrentAuthContext } from "@/lib/auth/session";
import {
  canAccessClubCommunityAndGallery,
  hasRole,
} from "@/lib/permissions/policy";
import { listCommunityPostsForMember } from "@/server/services/community-board.service";

export const metadata: Metadata = {
  title: "Club Community",
};

export const dynamic = "force-dynamic";

export default async function ClubCommunityPage() {
  const auth = await getCurrentAuthContext().catch(() => null);
  if (!auth) {
    redirect("/login?next=/community");
  }

  if (!canAccessClubCommunityAndGallery(auth.user)) {
    return (
      <section
        role="alert"
        className="rounded-lg border border-red-300 bg-red-50 p-6 text-red-950"
      >
        <h1 className="text-xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm">
          Active organizing club membership or administrator privileges are required to access the Magnificat Club Community.
        </p>
      </section>
    );
  }

  const posts = await listCommunityPostsForMember(auth.user);

  return (
    <CommunityBoardClient
      initialPosts={posts}
      currentUserName={auth.user.name}
      isAdmin={hasRole(auth.user, "ADMIN")}
    />
  );
}
