import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { registerForEvent } from "@/server/services/event.service";

const paramsSchema = z.object({ id: z.string().uuid() });

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/events/[id]/register",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const body = await parseJsonBody(req, { allowEmpty: true });

    const registration = await registerForEvent({
      actor: user,
      payload: {
        ...(typeof body === "object" && body !== null ? body : {}),
        eventId: id,
      },
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse({ registration }, requestId, 201);
  }
);
