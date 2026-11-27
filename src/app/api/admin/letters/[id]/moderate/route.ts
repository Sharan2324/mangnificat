import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  getClientIp,
  okResponse,
  parseJsonBody,
  withApiHandler,
} from "@/lib/http/api-response";
import { moderateUnsentLetter } from "@/server/services/letter.service";

const paramsSchema = z.object({ id: z.string().uuid() });

export const PATCH = withApiHandler<{ params: Promise<{ id: string }> }>(
  "PATCH /api/admin/letters/[id]/moderate",
  async (req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const body = await parseJsonBody(req);

    const letter = await moderateUnsentLetter({
      actor: user,
      letterId: id,
      payload: body,
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return okResponse({ letter }, requestId, 200);
  }
);
