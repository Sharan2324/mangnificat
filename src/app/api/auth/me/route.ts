import { requireAuthenticatedUser } from "@/lib/auth/session";
import { okResponse, withApiHandler } from "@/lib/http/api-response";

export const dynamic = "force-dynamic";

export const GET = withApiHandler("GET /api/auth/me", async (_req, { requestId }) => {
  const { user } = await requireAuthenticatedUser();
  return okResponse(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        status: user.status,
        roles: user.roles,
        permissions: Array.from(user.permissions).sort(),
        clubMemberships: user.clubMemberships,
        eventAssignments: user.eventAssignments,
      },
    },
    requestId,
    200
  );
});
