import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { updateUserStatus } from "@/server/services/user.service";

const paramsSchema = z.object({ id: z.string().uuid() });

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/users/[id]/status",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const body = await parseJsonBody(req);

    const updated = await updateUserStatus({
      actor: user,
      targetUserId: id,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse({ user: updated }, requestId, 200);
  }
);
