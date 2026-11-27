import { z } from "zod";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { getAccessibleEventById } from "@/server/services/event.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/events/[id]",
  async (_req, { params, requestId }) => {
    const auth = await getCurrentAuthContext();
    const { id } = paramsSchema.parse(await params);
    const event = await getAccessibleEventById(auth?.user ?? null, id);
    return okResponse({ event }, requestId, 200);
  }
);
