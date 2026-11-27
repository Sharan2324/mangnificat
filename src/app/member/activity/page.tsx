import {
  type MemberActivityRow,
  MemberActivityClient,
} from "@/components/member/MemberActivityClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listMyClubActivityHistory } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberActivityPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const logs = await listMyClubActivityHistory(ctx.user);

  return (
    <MemberActivityClient
      initialLogs={JSON.parse(JSON.stringify(logs)) as MemberActivityRow[]}
    />
  );
}
