import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { getAdminDashboardOverview } from "@/server/services/admin-dashboard.service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const overview = await getAdminDashboardOverview(user);
  const serializedOverview = {
    ...overview,
    recentAuditLogs: overview.recentAuditLogs.map((log) => ({
      ...log,
      createdAt: log.createdAt.toISOString(),
    })),
  };

  return <AdminDashboardClient initialOverview={serializedOverview} />;
}
