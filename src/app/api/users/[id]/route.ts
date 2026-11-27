import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { getUserProfile } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid() });

export const GET = withApiHandler<{ params: Promise<{ id: string }> }>(
  "GET /api/users/[id]",
  async (_req, { params, requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const { id } = paramsSchema.parse(await params);
    const profile = await getUserProfile(user, id);
    return okResponse({ user: profile }, requestId, 200);
  }
);
