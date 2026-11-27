import {
  type MemberEventAssignmentRow,
  type MemberTaskRow,
  MemberTasksClient,
} from "@/components/member/MemberTasksClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listAssignedTasksForMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberTasksPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const data = await listAssignedTasksForMember(ctx.user);
  const serializedTasks = JSON.parse(JSON.stringify(data.tasks)) as MemberTaskRow[];
  const serializedAssignments = JSON.parse(
    JSON.stringify(data.eventAssignments)
  ) as MemberEventAssignmentRow[];

  return (
    <MemberTasksClient
      membershipType={data.membershipType}
      initialTasks={serializedTasks}
      initialAssignments={serializedAssignments}
    />
  );
}
