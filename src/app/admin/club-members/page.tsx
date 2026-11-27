import { ClubMembersManager } from "@/components/admin/ClubMembersManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listClubsAndMembersAdmin } from "@/server/services/club.service";
import { listUsers } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export default async function AdminClubMembersPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [data, users] = await Promise.all([
    listClubsAndMembersAdmin(user),
    listUsers(user),
  ]);

  return (
    <ClubMembersManager
      initialClubs={data.clubs}
      initialMemberships={data.memberships}
      allUsers={users.map((u) => ({
        id: u.id,
        label: `${u.name} (${u.email})`,
      }))}
    />
  );
}
