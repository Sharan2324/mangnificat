import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getClientIp, withApiHandler } from "@/lib/http/api-response";
import { parseUuidParam } from "@/lib/validation/admin-schemas";
import { exportRegistrationsCsv } from "@/server/services/event.service";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(
  "GET /api/admin/registrations/export",
  async (req, { requestId }) => {
    const { user } = await requireAuthenticatedUser();
    const url = new URL(req.url);
    const eventIdParam = url.searchParams.get("eventId");
    const statusParam = url.searchParams.get("status") ?? undefined;

    const csv = await exportRegistrationsCsv({
      actor: user,
      filters: {
        eventId: eventIdParam ? parseUuidParam(eventIdParam, "eventId") : undefined,
        status: statusParam,
      },
      requestId,
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="magnificate-registrations.csv"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "x-request-id": requestId,
      },
    });
  }
);
