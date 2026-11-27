import { TreasureHuntManager } from "@/components/admin/TreasureHuntManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listTreasureHuntsAdmin } from "@/server/services/treasure-hunt.service";

export const dynamic = "force-dynamic";

export default async function AdminTreasureHuntPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const hunts = await listTreasureHuntsAdmin(user);

  return <TreasureHuntManager initialHunts={hunts} />;
}
