import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listCommunityPostsAdmin } from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/community/posts",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const filter = url.searchParams.get("filter") === "all" ? "all" : "reported";
    const posts = await listCommunityPostsAdmin(user, filter);
    return okResponse({ posts }, requestId, 200);
  }
);
