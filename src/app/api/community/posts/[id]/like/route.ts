import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { toggleCommunityPostLike } from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/community/posts/[id]/like",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const postId = parseUuidParam(id, "postId");
    const result = await toggleCommunityPostLike({
      actor: user,
      postId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
