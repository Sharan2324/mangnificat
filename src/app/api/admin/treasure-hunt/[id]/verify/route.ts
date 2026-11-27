import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { marshalVerifyClue } from "@/server/services/treasure-hunt.service";

export const dynamic = "force-dynamic";

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/treasure-hunt/[id]/verify",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const huntId = parseUuidParam(id, "huntId");
    const body = await parseJsonBody(req);
    const result = await marshalVerifyClue({
      actor: user,
      huntId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
