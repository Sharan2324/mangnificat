import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createCommunityPost,
  listCommunityPostsForMember,
} from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/community/posts",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const posts = await listCommunityPostsForMember(user);
    return okResponse({ posts }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/community/posts",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const post = await createCommunityPost({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ post }, requestId, 201);
  }
);
