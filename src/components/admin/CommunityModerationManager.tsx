"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";
import type { AdminModerationPostDto } from "@/server/services/community-board.service";
import { formatIstDateTime } from "@/lib/format/date";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export function CommunityModerationManager({
  initialReportedPosts,
  initialAllPosts,
}: {
  initialReportedPosts: AdminModerationPostDto[];
  initialAllPosts: AdminModerationPostDto[];
}) {
  const hydrated = useHydrated();
  const [filter, setFilter] = useState<"reported" | "all">("reported");
  const [reportedPosts, setReportedPosts] = useState(initialReportedPosts);
  const [allPosts, setAllPosts] = useState(initialAllPosts);
  const [deleteTarget, setDeleteTarget] = useState<AdminModerationPostDto | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const visiblePosts = filter === "reported" ? reportedPosts : allPosts;

  async function reloadBoth() {
    const [repData, allData] = await Promise.all([
      apiFetch<{ posts: AdminModerationPostDto[] }>(
        "/api/admin/community/posts?filter=reported"
      ),
      apiFetch<{ posts: AdminModerationPostDto[] }>(
        "/api/admin/community/posts?filter=all"
      ),
    ]);
    setReportedPosts(repData.posts);
    setAllPosts(allData.posts);
  }

  async function handleDismissReport(reportId: string) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/community/reports/${reportId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "DISMISSED" }),
      });
      await reloadBoth();
      setSuccess("Report marked as reviewed and dismissed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to dismiss report"
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeletePost() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/community/posts/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reloadBoth();
      setSuccess("Community post deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete community post"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Community Moderation
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            Review reported club community posts, inspect member report reasons, dismiss false alarms, or delete inappropriate posts.
          </p>
        </div>

        <Link
          href="/community"
          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
        >
          Open Club Community
        </Link>
      </div>

      <StatusBanner error={error} success={success} />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={filter === "reported"}
          onClick={() => setFilter("reported")}
          className={`inline-flex min-h-11 items-center rounded-md border px-4 py-2 text-sm font-semibold ${
            filter === "reported"
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
          }`}
        >
          Reported Posts ({reportedPosts.length})
        </button>
        <button
          type="button"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
          className={`inline-flex min-h-11 items-center rounded-md border px-4 py-2 text-sm font-semibold ${
            filter === "all"
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
          }`}
        >
          All Posts ({allPosts.length})
        </button>
      </div>

      <ResponsiveTable
        caption={
          filter === "reported"
            ? `Reported Community Posts (${reportedPosts.length})`
            : `All Club Community Posts (${allPosts.length})`
        }
        rows={visiblePosts}
        rowKey={(row) => row.id}
        emptyMessage={
          filter === "reported"
            ? "No reported community posts currently require review."
            : "No club community posts have been created yet."
        }
        columns={[
          {
            key: "post",
            header: "Post Content & Author",
            render: (row) => (
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  {row.title ?? "Untitled Club Note"}
                  {row.tag ? ` · ${row.tag}` : ""}
                </p>
                <p className="whitespace-pre-wrap text-xs text-slate-800">
                  {row.body}
                </p>
                <p className="text-xs text-slate-600">
                  Author: {row.author.name} ({row.author.email}) ·{" "}
                  {formatIstDateTime(row.createdAt)} · {row.likeCount} likes
                </p>
              </div>
            ),
          },
          {
            key: "reports",
            header: "Member Reports",
            render: (row) =>
              row.reports.length === 0 ? (
                <span className="text-xs text-slate-600">No reports</span>
              ) : (
                <ul className="space-y-2">
                  {row.reports.map((report) => (
                    <li
                      key={report.id}
                      className="rounded border border-slate-200 bg-slate-50 p-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {report.reporter.name} ({report.reporter.email})
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            report.status === "PENDING"
                              ? "bg-amber-100 text-amber-950"
                              : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {report.status}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-800">{report.reason}</p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-slate-600">
                        <span>{formatIstDateTime(report.createdAt)}</span>
                        {report.status === "PENDING" && (
                          <button
                            type="button"
                            disabled={!hydrated || busy}
                            onClick={() => void handleDismissReport(report.id)}
                            className="inline-flex min-h-11 items-center rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
                          >
                            Dismiss report
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <button
                type="button"
                disabled={!hydrated || busy}
                onClick={() => setDeleteTarget(row)}
                className="inline-flex min-h-11 items-center rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60"
              >
                Delete post
              </button>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete community post?"
        description={`Permanently delete "${deleteTarget?.title || `post by ${deleteTarget?.author.name ?? "member"}`}" along with its likes and reports?`}
        confirmLabel="Delete post"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeletePost}
      />
    </div>
  );
}
