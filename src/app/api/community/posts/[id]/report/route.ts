import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { reportCommunityPost } from "@/server/services/community-board.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/community/posts/[id]/report",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const postId = parseUuidParam(id, "postId");
    const body = await parseJsonBody(req);
    const report = await reportCommunityPost({
      actor: user,
      postId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ report }, requestId, 201);
  }
);
