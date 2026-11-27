import { RolesPermissionsManager } from "@/components/admin/RolesPermissionsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listRolesAndPermissionsAdmin } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const data = await listRolesAndPermissionsAdmin(user);

  return (
    <RolesPermissionsManager
      initialRoles={data.roles}
      permissions={data.permissions}
      initialUsers={data.users}
    />
  );
}
