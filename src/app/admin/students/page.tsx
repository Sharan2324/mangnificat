import { StudentsManager } from "@/components/admin/StudentsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listStudentsForAdmin } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const data = await listStudentsForAdmin(user);

  return (
    <StudentsManager
      initialStudents={data.students.map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
      }))}
      initialInvitations={data.invitations.map((inv) => ({
        ...inv,
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
      }))}
    />
  );
}
