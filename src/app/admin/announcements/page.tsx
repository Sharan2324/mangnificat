import { AnnouncementsManager } from "@/components/admin/AnnouncementsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listAnnouncementsAdmin } from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export default async function AdminAnnouncementsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const announcements = await listAnnouncementsAdmin(user);

  return (
    <AnnouncementsManager
      initialAnnouncements={announcements.map((a) => ({
        ...a,
        publishAt: a.publishAt ? a.publishAt.toISOString() : null,
        expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
