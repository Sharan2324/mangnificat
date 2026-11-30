import { TreeWishesModerationManager } from "@/components/admin/TreeWishesModerationManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listAllTreeWishesAdmin } from "@/server/services/tree-wish.service";

export const dynamic = "force-dynamic";

export default async function AdminTreeWishesPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const wishes = await listAllTreeWishesAdmin(user);

  return <TreeWishesModerationManager initialWishes={wishes} />;
}
