import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  addMemberResponsibility,
  removeMemberResponsibility,
} from "@/server/services/club.service";

export const dynamic = "force-dynamic";

const removeSchema = z.object({ responsibilityId: z.string().uuid() });

export const POST = withApiHandler(
  "POST /api/admin/clubs/responsibilities",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const responsibility = await addMemberResponsibility({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ responsibility }, requestId, 201);
  }
);

export const DELETE = withApiHandler(
  "DELETE /api/admin/clubs/responsibilities",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = removeSchema.parse(await parseJsonBody(req));
    const result = await removeMemberResponsibility({
      actor: user,
      responsibilityId: body.responsibilityId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
