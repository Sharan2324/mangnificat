import { SettingsManager } from "@/components/admin/SettingsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listPlatformSettingsAdmin } from "@/server/services/settings.service";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const settings = await listPlatformSettingsAdmin(user);

  return (
    <SettingsManager
      initialSettings={settings.map((s) => ({
        ...s,
        updatedAt: s.updatedAt.toISOString(),
      }))}
    />
  );
}
