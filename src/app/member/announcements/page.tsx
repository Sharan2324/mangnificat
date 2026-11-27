import {
  type MemberAnnouncementRow,
  MemberAnnouncementsClient,
} from "@/components/member/MemberAnnouncementsClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listInternalAnnouncementsForClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberAnnouncementsPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const announcements = await listInternalAnnouncementsForClubMember(ctx.user);

  return (
    <MemberAnnouncementsClient
      announcements={
        JSON.parse(JSON.stringify(announcements)) as MemberAnnouncementRow[]
      }
    />
  );
}
