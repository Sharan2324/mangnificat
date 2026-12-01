"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface MemberDashboardData {
  club: {
    id: string;
    slug: string;
    name: string;
    description: string | null;
  };
  membership: {
    id: string;
    memberType: string;
    title: string | null;
  };
  taskSummary: {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
  };
  responsibilities: Array<{
    id: string;
    code: string;
    label: string;
    status: string;
    updatedAt: string;
  }>;
  assignedEvents: Array<{
    id: string;
    slug: string;
    title: string;
    venue: string | null;
    startsAt: string;
    publicationStatus: string;
    assignment: {
      responsibility: string;
      canManageEvent: boolean;
      canManageRegistrations: boolean;
      canTrackParticipation: boolean;
    } | null;
  }>;
  checkInStats: { pending: number; checkedIn: number };
  participationCount: number;
  submissionSummary: {
    gallery: Array<{ moderationStatus: string; _count: { _all: number } }>;
    memories: Array<{ moderationStatus: string; _count: { _all: number } }>;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    createdAt: string;
  }>;
}

export function MemberDashboardClient({
  initialOverview,
}: {
  initialOverview: MemberDashboardData;
}) {
  const [overview, setOverview] = useState(initialOverview);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await apiFetch<{ overview: MemberDashboardData }>(
        "/api/club/dashboard"
      );
      setOverview(data.overview);
      setSuccess("Club dashboard metrics refreshed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh dashboard");
    } finally {
      setBusy(false);
    }
  }

  const galleryTotal = overview.submissionSummary.gallery.reduce(
    (sum, g) => sum + g._count._all,
    0
  );
  const memoryTotal = overview.submissionSummary.memories.reduce(
    (sum, m) => sum + m._count._all,
    0
  );

  const cards = [
    {
      label: "Assigned Tasks",
      value: overview.taskSummary.total,
      detail: `${overview.taskSummary.pending} pending · ${overview.taskSummary.completed} completed`,
      href: "/member/tasks",
    },
    {
      label: "Assigned Events",
      value: overview.assignedEvents.length,
      detail: "Scoped operations & schedules",
      href: "/member/events",
    },
    {
      label: "Registration Check-ins",
      value: overview.checkInStats.checkedIn,
      detail: `${overview.checkInStats.pending} awaiting arrival`,
      href: "/member/check-in",
    },
    {
      label: "Participation Logged",
      value: overview.participationCount,
      detail: "Across assigned participation events",
      href: "/member/participation",
    },
    {
      label: "My Submissions",
      value: galleryTotal + memoryTotal,
      detail: `${galleryTotal} gallery · ${memoryTotal} memories`,
      href: "/member/submissions",
    },
  ];

  return (
    <div className="member-dashboard space-y-6">
      <div className="winter-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-6 sm:p-7">
        <div>
          <p className="portal-eyebrow">Magnificat Organizing Club — Club Member Portal</p>
          <h1 className="portal-title">
            Club Member Dashboard
          </h1>
          <p className="portal-subtitle mt-1">
            {overview.club.name} · Tier:{" "}
            <strong className="text-[#481b2b]">
              {overview.membership.memberType}
            </strong>
            {overview.membership.title ? ` (${overview.membership.title})` : ""}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={refresh}
          className="portal-action inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {busy ? "Refreshing..." : "Refresh dashboard"}
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      <section aria-labelledby="member-stats-heading" className="space-y-3">
        <h2 id="member-stats-heading" className="portal-section-title">
          Your Operational Overview
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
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

      <section className="activity-panel winter-glass-panel" aria-labelledby="member-activity-title">
        <header className="activity-panel__header">
          <div>
            <p className="portal-eyebrow">Your workspace</p>
            <h2 id="member-activity-title">Recent Club Activity</h2>
          </div>
          <span className="activity-panel__count">{overview.recentActivity.length} recent</span>
        </header>
        {overview.recentActivity.length === 0 ? (
          <p className="activity-panel__empty">No personal actions recorded yet.</p>
        ) : (
          <div className="activity-list">
            {overview.recentActivity.map((row) => (
              <article className="activity-entry activity-entry--member" key={row.id}>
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
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
