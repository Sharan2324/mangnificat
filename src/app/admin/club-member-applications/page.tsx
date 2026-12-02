import { ClubMemberApplicationsManager } from "@/components/admin/ClubMemberApplicationsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listClubMemberApplications } from "@/server/services/club-member-application.service";

export const dynamic = "force-dynamic";

export default async function ClubMemberApplicationsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;
  const applications = await listClubMemberApplications(user);
  return <ClubMemberApplicationsManager initialApplications={applications.map((item) => ({ ...item, submittedAt: item.submittedAt.toISOString() }))} />;
}
