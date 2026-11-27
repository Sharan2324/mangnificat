import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  removeClubMembership,
  upsertClubMembership,
} from "@/server/services/club.service";

export const dynamic = "force-dynamic";

const removeMembershipSchema = z.object({ membershipId: z.string().uuid() });

export const POST = withApiHandler(
  "POST /api/admin/clubs/memberships",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);
    const membership = await upsertClubMembership({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ membership }, requestId, 200);
  }
);

export const DELETE = withApiHandler(
  "DELETE /api/admin/clubs/memberships",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = removeMembershipSchema.parse(await parseJsonBody(req));
    const result = await removeClubMembership({
      actor: user,
      membershipId: body.membershipId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
