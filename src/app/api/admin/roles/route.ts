import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { listRolesAndPermissionsAdmin } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/roles",
  async (_req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const data = await listRolesAndPermissionsAdmin(user);
    return okResponse(data, requestId, 200);
  }
);
