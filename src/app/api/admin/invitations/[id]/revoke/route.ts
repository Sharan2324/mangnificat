import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  withApiHandler,
} from "@/lib/http/api-response";
import { revokeInvitation } from "@/server/services/invitation.service";

const paramsSchema = z.object({ id: z.string().uuid() });

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/invitations/[id]/revoke",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);

    const updated = await revokeInvitation({
      actor: user,
      invitationId: id,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse(
      {
        invitation: {
          id: updated.id,
          status: updated.status,
          revokedAt: updated.revokedAt,
        },
      },
      requestId,
      200
    );
  }
);
