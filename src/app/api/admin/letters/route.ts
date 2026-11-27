import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getClientIp, okResponse, withApiHandler } from "@/lib/http/api-response";
import { recordAuditLog } from "@/server/services/audit.service";
import { listLettersForModeration } from "@/server/services/letter.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/letters",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const statusParam = url.searchParams.get("status");
    const status =
      statusParam === "PENDING" ||
      statusParam === "APPROVED" ||
      statusParam === "REJECTED"
        ? statusParam
        : undefined;

    const letters = await listLettersForModeration(user, { status });

    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.roles.join(","),
      action: "letter.moderation_viewed",
      targetType: "UnsentLetter",
      targetId: status ?? "ALL",
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
      metadata: { count: letters.length, statusFilter: status ?? null },
    });

    return okResponse({ letters }, requestId, 200);
  }
);
