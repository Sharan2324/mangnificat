"use client";

import { useState } from "react";
import { ResponsiveTable, StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface MemberActivityRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  requestId: string | null;
  metadata: unknown;
  createdAt: string;
}

export function MemberActivityClient({
  initialLogs,
}: {
  initialLogs: MemberActivityRow[];
}) {
  const [logs, setLogs] = useState(initialLogs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await apiFetch<{ logs: MemberActivityRow[] }>(
        "/api/club/activity"
      );
      setLogs(data.logs);
      setSuccess("Activity history updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load activity");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            My Activity History
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            Personal audit history for actions performed by your account inside Magnificate.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={refresh}
          className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
        >
          {busy ? "Refreshing..." : "Refresh history"}
        </button>
      </div>

      <StatusBanner error={error} success={success} />

      <ResponsiveTable
        caption={`Recorded Actions (${logs.length})`}
        rows={logs}
        rowKey={(r) => r.id}
        emptyMessage="No personal audit history entries recorded yet."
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
          {
            key: "meta",
            header: "Summary",
            render: (r) => (
              <code className="block max-w-xs truncate text-xs text-slate-700">
                {r.metadata ? JSON.stringify(r.metadata) : "—"}
              </code>
            ),
          },
        ]}
      />
    </div>
  );
}
