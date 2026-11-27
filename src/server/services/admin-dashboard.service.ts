import "server-only";
import { getPrisma } from "@/lib/db/prisma";
import { PERMISSIONS } from "@/lib/permissions/catalog";
import {
  type AuthUserContext,
  requirePermission,
} from "@/lib/permissions/policy";

export async function getAdminDashboardOverview(actor: AuthUserContext) {
  requirePermission(actor, PERMISSIONS.AUDIT_READ);
  const prisma = getPrisma();

  const [
    totalUsers,
    activeStudents,
    suspendedUsers,
    activeClubMembers,
    activeClubs,
    pendingInvitations,
    eventsByStatus,
    scheduleTotal,
    schedulePublished,
    regTotal,
    regConfirmed,
    regWaitlisted,
    regCheckedIn,
    participationAgg,
    pendingLetters,
    pendingGallery,
    pendingMemories,
    publishedAnnouncements,
    publishedContentBlocks,
    secretSantaCampaigns,
    treasureHunts,
    recentAuditLogs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: {
        status: "ACTIVE",
        userRoles: { some: { role: { key: "STUDENT" } } },
      },
    }),
    prisma.user.count({ where: { status: "SUSPENDED" } }),
    prisma.user.count({
      where: {
        status: "ACTIVE",
        userRoles: { some: { role: { key: "CLUB_MEMBER" } } },
      },
    }),
    prisma.club.count({ where: { isActive: true } }),
    prisma.invitation.count({
      where: { status: "PENDING", expiresAt: { gt: new Date() } },
    }),
    prisma.event.groupBy({
      by: ["publicationStatus"],
      _count: { _all: true },
    }),
    prisma.scheduleItem.count(),
    prisma.scheduleItem.count({ where: { isPublished: true } }),
    prisma.eventRegistration.count(),
    prisma.eventRegistration.count({ where: { status: "CONFIRMED" } }),
    prisma.eventRegistration.count({ where: { status: "WAITLISTED" } }),
    prisma.eventRegistration.count({ where: { checkedInAt: { not: null } } }),
    prisma.participationRecord.aggregate({
      _count: { _all: true },
      _sum: { points: true },
    }),
    prisma.unsentLetter.count({ where: { moderationStatus: "PENDING" } }),
    prisma.galleryItem.count({ where: { moderationStatus: "PENDING" } }),
    prisma.memoryItem.count({ where: { moderationStatus: "PENDING" } }),
    prisma.announcement.count({ where: { status: "PUBLISHED" } }),
    prisma.publicContentBlock.count({ where: { isPublished: true } }),
    prisma.secretSantaCampaign.count(),
    prisma.treasureHuntConfig.count(),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        actorRole: true,
        createdAt: true,
        actor: {
          select: { name: true, email: true },
        },
      },
    }),
  ]);

  const statusMap: Record<string, number> = {};
  let eventsTotal = 0;
  for (const row of eventsByStatus) {
    statusMap[row.publicationStatus] = row._count._all;
    eventsTotal += row._count._all;
  }

  return {
    users: {
      totalUsers,
      activeStudents,
      suspendedUsers,
      activeClubMembers,
      activeClubs,
      pendingInvitations,
    },
    events: {
      total: eventsTotal,
      published: statusMap.PUBLISHED ?? 0,
      draft: statusMap.DRAFT ?? 0,
      cancelled: statusMap.CANCELLED ?? 0,
      archived: statusMap.ARCHIVED ?? 0,
    },
    schedule: {
      total: scheduleTotal,
      published: schedulePublished,
    },
    registrations: {
      total: regTotal,
      confirmed: regConfirmed,
      waitlisted: regWaitlisted,
      checkedIn: regCheckedIn,
    },
    participation: {
      totalRecords: participationAgg._count._all,
      totalPoints: participationAgg._sum.points ?? 0,
    },
    moderation: {
      pendingLetters,
      pendingGallery,
      pendingMemories,
      totalPending: pendingLetters + pendingGallery + pendingMemories,
    },
    community: {
      publishedAnnouncements,
      publishedContentBlocks,
    },
    activities: {
      secretSantaCampaigns,
      treasureHunts,
    },
    recentAuditLogs,
  };
}
