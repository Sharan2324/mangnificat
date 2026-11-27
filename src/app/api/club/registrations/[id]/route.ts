import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { updateRegistrationByClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/club/registrations/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const registrationId = parseUuidParam(id, "registrationId");
    const body = await parseJsonBody(req);
    const registration = await updateRegistrationByClubMember({
      actor: user,
      registrationId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ registration }, requestId, 200);
  }
);
