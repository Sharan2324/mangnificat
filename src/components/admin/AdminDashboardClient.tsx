"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminInvitePanel } from "@/components/admin/AdminInvitePanel";
import { formatIstDateTime } from "@/lib/format/date";
import { ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

interface DashboardOverview {
  users: {
    totalUsers: number;
    activeStudents: number;
    suspendedUsers: number;
    activeClubMembers: number;
    activeClubs: number;
    pendingInvitations: number;
  };
  events: {
    total: number;
    published: number;
    draft: number;
    cancelled: number;
    archived: number;
  };
  schedule: { total: number; published: number };
  registrations: {
    total: number;
    confirmed: number;
    waitlisted: number;
    checkedIn: number;
  };
  participation: { totalRecords: number; totalPoints: number };
  moderation: {
    pendingLetters: number;
    pendingGallery: number;
    pendingMemories: number;
    totalPending: number;
  };
  community: { publishedAnnouncements: number; publishedContentBlocks: number };
  activities: { secretSantaCampaigns: number; treasureHunts: number };
  recentAuditLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    actorRole: string | null;
    createdAt: string;
    actor: { name: string; email: string } | null;
  }>;
}

export function AdminDashboardClient({
  initialOverview,
}: {
  initialOverview: DashboardOverview;
}) {
  const [overview, setOverview] = useState(initialOverview);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ overview: DashboardOverview }>(
        "/api/admin/dashboard"
      );
      setOverview(data.overview);
      setSuccess("Dashboard metrics refreshed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh metrics");
    } finally {
      setLoading(false);
    }
  }

  const statCards = [
    {
      label: "Active Students",
      value: overview.users.activeStudents,
      detail: `${overview.users.pendingInvitations} pending invitations`,
      href: "/admin/students",
    },
    {
      label: "Club Members",
      value: overview.users.activeClubMembers,
      detail: `${overview.users.activeClubs} active clubs`,
      href: "/admin/club-members",
    },
    {
      label: "Festival Events",
      value: overview.events.total,
      detail: `${overview.events.published} published / ${overview.events.draft} draft`,
      href: "/admin/events",
    },
    {
      label: "Schedule Slots",
      value: overview.schedule.total,
      detail: `${overview.schedule.published} published`,
      href: "/admin/schedule",
    },
    {
      label: "Registrations",
      value: overview.registrations.total,
      detail: `${overview.registrations.checkedIn} checked in (${overview.registrations.waitlisted} waitlisted)`,
      href: "/admin/registrations",
    },
    {
      label: "Participation Points",
      value: overview.participation.totalPoints,
      detail: `${overview.participation.totalRecords} recorded entries`,
      href: "/admin/participation",
    },
    {
      label: "Moderation Queue",
      value: overview.moderation.totalPending,
      detail: `${overview.moderation.pendingLetters} letters, ${overview.moderation.pendingGallery} gallery, ${overview.moderation.pendingMemories} memories`,
      href: "/admin/letters",
    },
    {
      label: "Special Activities",
      value:
        overview.activities.secretSantaCampaigns +
        overview.activities.treasureHunts,
      detail: `${overview.activities.secretSantaCampaigns} Secret Santa / ${overview.activities.treasureHunts} Treasure Hunts`,
      href: "/admin/secret-santa",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-700">
            Live database metrics and operations hub for Magnificate (December 1–12, 2026).
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={refresh}
          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          {loading ? "Refreshing..." : "Refresh metrics"}
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      <section aria-labelledby="dashboard-metrics-heading" className="space-y-3">
        <h2 id="dashboard-metrics-heading" className="text-lg font-semibold text-slate-900">
          Platform Metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => (
            <Link
              key={card.label}
              href={card.href}
              className="block rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-400"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {card.label}
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-700">{card.detail}</p>
            </Link>
          ))}
        </div>
      </section>

      <ResponsiveTable
        caption="Recent Administrative Audit Activity"
        rows={overview.recentAuditLogs}
        rowKey={(row) => row.id}
        emptyMessage="No audit log entries recorded yet."
        columns={[
          {
            key: "when",
            header: "Time",
            render: (row) => formatIstDateTime(row.createdAt),
          },
          {
            key: "action",
            header: "Action",
            render: (row) => (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                {row.action}
              </code>
            ),
          },
          {
            key: "target",
            header: "Target",
            render: (row) => (
              <span>
                {row.targetType}
                {row.targetId ? ` (${row.targetId.slice(0, 8)}...)` : ""}
              </span>
            ),
          },
          {
            key: "actor",
            header: "Actor",
            render: (row) =>
              row.actor ? `${row.actor.name} (${row.actor.email})` : "System",
          },
        ]}
      />

      <AdminInvitePanel onInvited={refresh} />
    </div>
  );
}
