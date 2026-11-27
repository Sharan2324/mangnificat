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
  removeEventAssignment,
  upsertEventAssignment,
} from "@/server/services/event.service";

export const dynamic = "force-dynamic";

const removeSchema = z.object({ userId: z.string().uuid() });

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/events/[id]/assignments",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const body = await parseJsonBody(req);
    const assignment = await upsertEventAssignment({
      actor: user,
      eventId,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse({ assignment }, requestId, 200);
  }
);

export const DELETE = withApiHandler<{ params: Promise<{ id: string }> }>(
  "DELETE /api/admin/events/[id]/assignments",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = await params;
    const eventId = parseUuidParam(id, "eventId");
    const body = removeSchema.parse(await parseJsonBody(req));
    const result = await removeEventAssignment({
      actor: user,
      eventId,
      userId: body.userId,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    return okResponse(result, requestId, 200);
  }
);
