import {
  type MemberParticipationEventOption,
  type MemberParticipationRow,
  type MemberParticipationUserOption,
  MemberParticipationClient,
} from "@/components/member/MemberParticipationClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listParticipationForClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberParticipationPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const data = await listParticipationForClubMember(ctx.user);

  return (
    <MemberParticipationClient
      memberType={ctx.membership.memberType}
      initialEvents={
        JSON.parse(JSON.stringify(data.events)) as MemberParticipationEventOption[]
      }
      initialParticipants={
        JSON.parse(
          JSON.stringify(data.participants)
        ) as MemberParticipationUserOption[]
      }
      initialRecords={
        JSON.parse(JSON.stringify(data.records)) as MemberParticipationRow[]
      }
    />
  );
}
