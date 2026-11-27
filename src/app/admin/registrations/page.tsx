import { RegistrationsManager } from "@/components/admin/RegistrationsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import {
  listAdminEvents,
  listAdminRegistrations,
} from "@/server/services/event.service";

export const dynamic = "force-dynamic";

export default async function AdminRegistrationsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [registrations, events] = await Promise.all([
    listAdminRegistrations(user),
    listAdminEvents(user),
  ]);

  return (
    <RegistrationsManager
      initialRegistrations={registrations.map((r) => ({
        ...r,
        checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }))}
      events={events.map((e) => ({ id: e.id, title: e.title }))}
    />
  );
}
