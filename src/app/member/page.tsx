import {
  type MemberDashboardData,
  MemberDashboardClient,
} from "@/components/member/MemberDashboardClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { getClubMemberDashboard } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberDashboardPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const overview = await getClubMemberDashboard(ctx.user);
  const serialized = JSON.parse(JSON.stringify(overview)) as MemberDashboardData;

  return <MemberDashboardClient initialOverview={serialized} />;
}
