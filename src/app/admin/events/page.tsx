import { EventsManager } from "@/components/admin/EventsManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { listClubsAndMembersAdmin } from "@/server/services/club.service";
import { listAdminEvents } from "@/server/services/event.service";
import { listMediaAssetsAdmin } from "@/server/services/media.service";
import { listUsers } from "@/server/services/user.service";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const [events, clubsData, users, assets] = await Promise.all([
    listAdminEvents(user),
    listClubsAndMembersAdmin(user),
    listUsers(user),
    listMediaAssetsAdmin(user),
  ]);

  return (
    <EventsManager
      initialEvents={events.map((ev) => ({
        ...ev,
        startsAt: ev.startsAt.toISOString(),
        endsAt: ev.endsAt.toISOString(),
        registrationOpensAt: ev.registrationOpensAt
          ? ev.registrationOpensAt.toISOString()
          : null,
        registrationClosesAt: ev.registrationClosesAt
          ? ev.registrationClosesAt.toISOString()
          : null,
      }))}
      clubs={clubsData.clubs
        .filter((c) => c.isActive && c.isOrganizingClub)
        .map((c) => ({ id: c.id, label: c.name }))}
      users={users.map((u) => ({ id: u.id, label: `${u.name} (${u.email})` }))}
      initialAssets={assets.map((a) => ({
        id: a.id,
        originalFilename: a.originalFilename,
        mimeType: a.mimeType,
        isPublic: a.isPublic,
      }))}
    />
  );
}
