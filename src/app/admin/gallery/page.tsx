import { GalleryManager } from "@/components/admin/GalleryManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listGalleryAdmin } from "@/server/services/community.service";
import { listAdminEvents } from "@/server/services/event.service";
import { listMediaAssetsAdmin } from "@/server/services/media.service";

export const dynamic = "force-dynamic";

export default async function AdminGalleryPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [items, assets, events] = await Promise.all([
    listGalleryAdmin(user),
    listMediaAssetsAdmin(user),
    listAdminEvents(user),
  ]);

  return (
    <GalleryManager
      initialItems={items}
      initialAssets={assets.map((a) => ({
        id: a.id,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        isPublic: a.isPublic,
      }))}
      events={events.map((e) => ({ id: e.id, title: e.title }))}
    />
  );
}
