import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { eventEmailUpdateSchema } from "@/lib/validation/admin-schemas";
import {
  getEventEmailUpdatePreview,
  sendEventUpdateBatchForAdmin,
} from "@/server/services/email.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/admin/events/[id]/email-update",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const preview = await getEventEmailUpdatePreview(user, id);
    return okResponse(preview, requestId, 200);
  }
);

export const POST = withApiHandler<{ params: Promise<{ id: string }> }>(
  "POST /api/admin/events/[id]/email-update",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const body = await parseJsonBody(req);
    const parsed = eventEmailUpdateSchema.parse(body);

    const result = await sendEventUpdateBatchForAdmin({
      actor: user,
      eventId: id,
      subject: parsed.subject,
      message: parsed.message,
      batchKey: parsed.batchKey,
      idempotencyKey: parsed.idempotencyKey,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse(result, requestId, 200);
  }
);
