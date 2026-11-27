import { z } from "zod";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listPublicScheduleItems } from "@/server/services/public-site.service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  day: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "day must be YYYY-MM-DD")
    .optional(),
});

export const GET = withApiHandler(
  "GET /api/public/schedule",
  async (req, { requestId }) => {
    const url = new URL(req.url);
    const parsed = querySchema.parse({
      day: url.searchParams.get("day") || undefined,
    });
    const items = await listPublicScheduleItems({ day: parsed.day });
    return okResponse({ items }, requestId, 200);
  }
);
