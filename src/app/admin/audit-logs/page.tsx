import { AuditLogsViewer } from "@/components/admin/AuditLogsViewer";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { queryAuditLogsAdmin } from "@/server/services/audit-query.service";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const data = await queryAuditLogsAdmin(user, { limit: 100 });

  return (
    <AuditLogsViewer
      initialLogs={data.logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      }))}
      targetTypes={data.targetTypes}
    />
  );
}
