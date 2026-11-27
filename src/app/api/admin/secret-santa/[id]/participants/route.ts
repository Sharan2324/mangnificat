import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  addSecretSantaParticipant,
  removeSecretSantaParticipant,
} from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

const removeSchema = z.object({ participantId: z.string().uuid() });

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/secret-santa/[id]/participants",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const body = await parseJsonBody(req);
    const participant = await addSecretSantaParticipant({
      actor: user,
      campaignId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ participant }, requestId, 201);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/secret-santa/[id]/participants",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const campaignId = parseUuidParam(id, "campaignId");
    const body = removeSchema.parse(await parseJsonBody(req));
    const result = await removeSecretSantaParticipant({
      actor: user,
      campaignId,
      participantId: body.participantId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
