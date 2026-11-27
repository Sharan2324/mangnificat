import { ContentBlocksManager } from "@/components/admin/ContentBlocksManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listContentBlocksAdmin } from "@/server/services/community.service";

export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const blocks = await listContentBlocksAdmin(user);

  return (
    <ContentBlocksManager
      initialBlocks={blocks.map((b) => ({
        ...b,
        updatedAt: b.updatedAt.toISOString(),
      }))}
    />
  );
}
