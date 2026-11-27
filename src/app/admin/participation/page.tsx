import { ParticipationManager } from "@/components/admin/ParticipationManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listAdminEvents } from "@/server/services/event.service";
import { listParticipationRecordsAdmin } from "@/server/services/participation.service";
import { listUsers } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export default async function AdminParticipationPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [data, events, users] = await Promise.all([
    listParticipationRecordsAdmin(user),
    listAdminEvents(user),
    listUsers(user),
  ]);

  return (
    <ParticipationManager
      initialRecords={data.records.map((r) => ({
        ...r,
        recordedAt: r.recordedAt.toISOString(),
      }))}
      initialSummary={data.summary}
      events={events.map((e) => ({ id: e.id, title: e.title }))}
      users={users.map((u) => ({ id: u.id, label: `${u.name} (${u.email})` }))}
    />
  );
}
