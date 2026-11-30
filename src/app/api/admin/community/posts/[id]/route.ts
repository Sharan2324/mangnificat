import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { deleteCommunityPostAdmin } from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/community/posts/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const postId = parseUuidParam(id, "postId");
    const result = await deleteCommunityPostAdmin({
      actor: user,
      postId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
