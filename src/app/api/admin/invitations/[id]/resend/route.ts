import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { resendInvitationEmail } from "@/server/services/invitation.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });
const resendBodySchema = z.object({
  forceRotate: z.boolean().optional(),
});

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/invitations/[id]/resend",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const body = await parseJsonBody(req, { allowEmpty: true });
    const parsed = resendBodySchema.parse(body);

    const { invitation, emailDelivery, rawToken } = await resendInvitationEmail({
      actor: user,
      invitationId: id,
      forceRotate: parsed.forceRotate,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    const devAcceptPath =
      getEnv().NODE_ENV === "development"
        ? `/invite?token=${encodeURIComponent(rawToken)}`
        : undefined;

    return okResponse(
      {
        invitation,
        emailDelivery,
        ...(devAcceptPath ? { devAcceptPath } : {}),
      },
      requestId,
      200
    );
  }
);
