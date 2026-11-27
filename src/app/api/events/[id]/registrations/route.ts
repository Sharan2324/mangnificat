import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listEventRegistrationsForManager } from "@/server/services/event.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/events/[id]/registrations",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const registrations = await listEventRegistrationsForManager(user, id);
    return okResponse({ registrations }, requestId, 200);
  }
);
