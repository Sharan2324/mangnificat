import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import {
  deleteParticipationRecord,
  updateParticipationRecord,
} from "@/server/services/participation.service";

export const dynamic = "force-dynamic";

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/participation/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const recordId = parseUuidParam(id, "recordId");
    const body = await parseJsonBody(req);
    const record = await updateParticipationRecord({
      actor: user,
      recordId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ record }, requestId, 200);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/participation/[id]",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const recordId = parseUuidParam(id, "recordId");
    const result = await deleteParticipationRecord({
      actor: user,
      recordId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
