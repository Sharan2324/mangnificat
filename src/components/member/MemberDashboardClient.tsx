"use client";

import Link from "next/link";
import { useState } from "react";
import { ResponsiveTable, StatusBanner, apiFetch } from "@/components/admin/admin-ui";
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
  announcements: Array<{
    id: string;
    title: string;
    priority: string;
    pinned: boolean;
    createdAt: string;
  }>;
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
    {
      label: "Internal Notices",
      value: overview.announcements.length,
      detail: "Active club announcements",
      href: "/member/announcements",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Club Member Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            {overview.club.name} · Tier:{" "}
            <strong className="text-slate-900">
              {overview.membership.memberType}
            </strong>
            {overview.membership.title ? ` (${overview.membership.title})` : ""}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={refresh}
          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          {busy ? "Refreshing..." : "Refresh dashboard"}
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      <section aria-labelledby="member-stats-heading" className="space-y-3">
        <h2 id="member-stats-heading" className="text-lg font-semibold text-slate-900">
          Your Operational Overview
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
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
        caption={`Recent Club Activity (${overview.recentActivity.length})`}
        rows={overview.recentActivity}
        rowKey={(r) => r.id}
        emptyMessage="No personal actions recorded yet."
        columns={[
          {
            key: "when",
            header: "Time (IST)",
            render: (r) => formatIstDateTime(r.createdAt),
          },
          {
            key: "action",
            header: "Action",
            render: (r) => (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                {r.action}
              </code>
            ),
          },
          {
            key: "target",
            header: "Target",
            render: (r) =>
              `${r.targetType}${r.targetId ? ` (${r.targetId.slice(0, 8)}...)` : ""}`,
          },
        ]}
      />
    </div>
  );
}
