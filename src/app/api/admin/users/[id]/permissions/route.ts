import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { updateUserPermissionOverride } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export const PUT = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PUT /api/admin/users/[id]/permissions",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const targetUserId = parseUuidParam(id, "userId");
    const body = await parseJsonBody(req);
    const result = await updateUserPermissionOverride({
      actor: user,
      targetUserId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
