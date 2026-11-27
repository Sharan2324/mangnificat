import { ScheduleManager } from "@/components/admin/ScheduleManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listAdminEvents } from "@/server/services/event.service";
import { listScheduleItemsAdmin } from "@/server/services/schedule.service";

export const dynamic = "force-dynamic";

export default async function AdminSchedulePage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [items, events] = await Promise.all([
    listScheduleItemsAdmin(user),
    listAdminEvents(user),
  ]);

  return (
    <ScheduleManager
      initialItems={items.map((item) => ({
        ...item,
        dayDate: item.dayDate.toISOString(),
      }))}
      events={events.map((e) => ({ id: e.id, title: e.title }))}
    />
  );
}
