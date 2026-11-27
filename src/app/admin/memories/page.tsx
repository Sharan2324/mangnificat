import { MemoriesManager } from "@/components/admin/MemoriesManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listMemoriesAdmin } from "@/server/services/community.service";
import { listMediaAssetsAdmin } from "@/server/services/media.service";

export const dynamic = "force-dynamic";

export default async function AdminMemoriesPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [items, assets] = await Promise.all([
    listMemoriesAdmin(user),
    listMediaAssetsAdmin(user),
  ]);

  return (
    <MemoriesManager
      initialItems={items.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      }))}
      initialAssets={assets.map((a) => ({
        id: a.id,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        isPublic: a.isPublic,
      }))}
    />
  );
}
