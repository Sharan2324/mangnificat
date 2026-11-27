import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listEmailDeliveryHistoryAdmin } from "@/server/services/email.service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  eventId: z.string().uuid().optional(),
  emailType: z.enum(["INVITATION", "EVENT_UPDATE"]).optional(),
  limit: z.coerce.number().int().min(1).max(150).optional(),
});

export const GET = withApiHandler(
  "GET /api/admin/email-history",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const parsed = querySchema.parse({
      eventId: url.searchParams.get("eventId") || undefined,
      emailType: url.searchParams.get("emailType") || undefined,
      limit: url.searchParams.get("limit") || undefined,
    });

    const logs = await listEmailDeliveryHistoryAdmin(user, parsed);
    return okResponse({ logs }, requestId, 200);
  }
);
