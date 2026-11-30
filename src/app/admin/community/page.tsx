import { CommunityModerationManager } from "@/components/admin/CommunityModerationManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listCommunityPostsAdmin } from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export default async function AdminCommunityModerationPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [reportedPosts, allPosts] = await Promise.all([
    listCommunityPostsAdmin(user, "reported"),
    listCommunityPostsAdmin(user, "all"),
  ]);

  return (
    <CommunityModerationManager
      initialReportedPosts={reportedPosts}
      initialAllPosts={allPosts}
    />
  );
}
