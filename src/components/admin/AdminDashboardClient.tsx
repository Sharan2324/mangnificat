"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminInvitePanel } from "@/components/admin/AdminInvitePanel";
import { formatIstDateTime } from "@/lib/format/date";
import { StatusBanner, apiFetch } from "./admin-ui";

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
    <div className="admin-dashboard space-y-6">
      <div className="winter-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-6 sm:p-7">
        <div>
          <p className="portal-eyebrow">Magnificat 2026 · Administrator Portal</p>
          <h1 className="portal-title">Admin Dashboard</h1>
          <p className="portal-subtitle mt-1">
            Live database metrics and operations hub for Magnificat (December 1–12, 2026).
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={refresh}
          className="portal-action inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {loading ? "Refreshing..." : "Refresh metrics"}
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      <section aria-labelledby="dashboard-metrics-heading" className="space-y-3">
        <h2 id="dashboard-metrics-heading" className="portal-section-title">
          Platform Metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => (
            <Link
              key={card.label}
              href={card.href}
              className="winter-glass-card block rounded-2xl p-4 transition-transform hover:-translate-y-0.5"
            >
              <p className="portal-eyebrow text-xs">
                {card.label}
              </p>
              <p className="mt-1 text-3xl font-bold text-[#481b2b]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#684b52]">{card.detail}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="activity-panel winter-glass-panel" aria-labelledby="admin-activity-title">
        <header className="activity-panel__header">
          <div>
            <p className="portal-eyebrow">Security &amp; operations</p>
            <h2 id="admin-activity-title">Recent Administrative Audit Activity</h2>
          </div>
          <span className="activity-panel__count">{overview.recentAuditLogs.length} recent</span>
        </header>
        {overview.recentAuditLogs.length === 0 ? (
          <p className="activity-panel__empty">No audit log entries recorded yet.</p>
        ) : (
          <div className="activity-list">
            {overview.recentAuditLogs.map((row) => (
              <article className="activity-entry activity-entry--admin" key={row.id}>
                <time className="activity-entry__time" dateTime={row.createdAt}>
                  {formatIstDateTime(row.createdAt)}
                </time>
                <div className="activity-entry__field">
                  <span>Action</span>
                  <code>{row.action}</code>
                </div>
                <div className="activity-entry__field">
                  <span>Target</span>
                  <strong>{`${row.targetType}${row.targetId ? ` (${row.targetId.slice(0, 8)}...)` : ""}`}</strong>
                </div>
                <div className="activity-entry__field">
                  <span>Actor</span>
                  <strong>{row.actor ? `${row.actor.name} (${row.actor.email})` : "System"}</strong>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <AdminInvitePanel onInvited={refresh} />
    </div>
  );
}
