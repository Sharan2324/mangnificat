import { SecretSantaManager } from "@/components/admin/SecretSantaManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listClubsAndMembersAdmin } from "@/server/services/club.service";
import { listSecretSantaCampaigns } from "@/server/services/secret-santa.service";

export const dynamic = "force-dynamic";

export default async function AdminSecretSantaPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [campaigns, clubsData] = await Promise.all([
    listSecretSantaCampaigns(user),
    listClubsAndMembersAdmin(user),
  ]);

  return (
    <SecretSantaManager
      initialCampaigns={campaigns.map((c) => ({
        ...c,
        matchedAt: c.matchedAt ? c.matchedAt.toISOString() : null,
      }))}
      clubs={clubsData.clubs
        .filter((c) => c.isActive && c.isOrganizingClub)
        .map((c) => ({ id: c.id, name: c.name, slug: c.slug }))}
    />
  );
}
