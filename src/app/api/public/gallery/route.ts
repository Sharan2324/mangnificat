import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { requireClubCommunityAndGalleryAccess } from "@/lib/permissions/policy";
import { listClubGalleryItems } from "@/server/services/public-site.service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  eventSlug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/i)
    .optional(),
  category: z.string().trim().min(1).max(60).optional(),
});

export const GET = withApiHandler(
  "GET /api/public/gallery",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    requireClubCommunityAndGalleryAccess(user);
    const url = new URL(req.url);
    const parsed = querySchema.parse({
      eventSlug: url.searchParams.get("eventSlug") || undefined,
      category: url.searchParams.get("category") || undefined,
    });
    const items = await listClubGalleryItems(user, parsed);
    return okResponse({ items }, requestId, 200);
  }
);
