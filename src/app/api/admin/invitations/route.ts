import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import {
  createInvitation,
  listInvitations,
} from "@/server/services/invitation.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/invitations",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const invitations = await listInvitations(user);
    return okResponse({ invitations }, requestId, 200);
  }
);

export const POST = withApiHandler(
  "POST /api/admin/invitations",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const body = await parseJsonBody(req);

    const { invitation, emailDelivery, rawToken } = await createInvitation({
      actor: user,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    const devAcceptPath =
      getEnv().NODE_ENV === "development"
        ? `/invite?token=${encodeURIComponent(rawToken)}`
        : undefined;

    // Never expose rawToken in production APIs, test mode, or logs.
    return okResponse(
      {
        invitation,
        emailDelivery,
        ...(devAcceptPath ? { devAcceptPath } : {}),
      },
      requestId,
      201
    );
  }
);
