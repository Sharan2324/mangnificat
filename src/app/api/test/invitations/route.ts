import { listDevInvitationDeliveries } from "@/lib/auth/dev-mailbox";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { isTestEndpointsEnabled } from "@/lib/env";
import { NotFoundError } from "@/lib/errors/app-error";
import { okResponse, withApiHandler } from "@/lib/http/api-response";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import { requirePermission } from "@/lib/permissions/policy";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/test/invitations",
  async (req, { requestId }) => {
    if (!isTestEndpointsEnabled()) {
      throw new NotFoundError("Not found");
    }

    const { user } = await requireAuthenticatedUser();
    requirePermission(user, PERMISSIONS.INVITATIONS_READ);

    const url = new URL(req.url);
    const email = url.searchParams.get("email") ?? undefined;
    const deliveries = listDevInvitationDeliveries(email);

    return okResponse({ deliveries }, requestId, 200);
  }
);
