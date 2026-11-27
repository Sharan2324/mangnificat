import { type MediaAssetOption } from "@/components/admin/admin-ui";
import {
  type MemberAssignedEventRow,
  MemberEventsClient,
} from "@/components/member/MemberEventsClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listAssignedEventsForMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberEventsPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const data = await listAssignedEventsForMember(ctx.user);
  const serializedEvents = JSON.parse(
    JSON.stringify(data.events)
  ) as MemberAssignedEventRow[];
  const serializedAssets = JSON.parse(
    JSON.stringify(data.mediaAssets)
  ) as MediaAssetOption[];

  return (
    <MemberEventsClient
      memberType={ctx.membership.memberType}
      initialEvents={serializedEvents}
      initialAssets={serializedAssets}
    />
  );
}
