import {
  type CheckInEventOption,
  type CheckInRegistrationRow,
  MemberCheckInClient,
} from "@/components/member/MemberCheckInClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import {
  listClubCheckInEvents,
  listRegistrationsForClubMember,
} from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberCheckInPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const events = await listClubCheckInEvents(ctx.user);
  const initialEventId = events[0]?.id ?? "";
  const registrations = initialEventId
    ? await listRegistrationsForClubMember(ctx.user, initialEventId)
    : [];

  return (
    <MemberCheckInClient
      memberType={ctx.membership.memberType}
      events={JSON.parse(JSON.stringify(events)) as CheckInEventOption[]}
      initialEventId={initialEventId}
      initialRegistrations={
        JSON.parse(JSON.stringify(registrations)) as CheckInRegistrationRow[]
      }
    />
  );
}
