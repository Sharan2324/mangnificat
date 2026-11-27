import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listStudentsForAdmin } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/students",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const search = url.searchParams.get("search") ?? undefined;
    const data = await listStudentsForAdmin(user, search);
    return okResponse(data, requestId, 200);
  }
);
