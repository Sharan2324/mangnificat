import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listUsers } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/users",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const users = await listUsers(user);
    return okResponse({ users }, requestId, 200);
  }
);
