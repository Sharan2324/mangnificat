"use client";

import { useState } from "react";
import { formatIstDateTime } from "@/lib/format/date";
import { ResponsiveTable, StatusBanner, apiFetch } from "./admin-ui";

export interface AuditLogRow {
  id: string;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  requestId: string | null;
  metadata: unknown;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
}

export function AuditLogsViewer({
  initialLogs,
  targetTypes,
}: {
  initialLogs: AuditLogRow[];
  targetTypes: string[];
}) {
  const [logs, setLogs] = useState(initialLogs);
  const [targetType, setTargetType] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runFilter(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (targetType) qs.set("targetType", targetType);
      if (actionFilter.trim()) qs.set("action", actionFilter.trim());
      if (search.trim()) qs.set("search", search.trim());
      const data = await apiFetch<{ logs: AuditLogRow[] }>(
        `/api/admin/audit-logs?${qs.toString()}`
      );
      setLogs(data.logs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to query audit logs"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Activity & Security Audit Logs
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Inspect administrative actions, authentication events, moderation reviews, and Secret Santa access logs.
        </p>
      </div>

      <StatusBanner error={error} success={null} />

      <form
        onSubmit={runFilter}
        className="grid gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-4"
      >
        <div>
          <label htmlFor="audit-target" className="text-sm font-medium text-slate-900">
            Target entity
          </label>
          <select
            id="audit-target"
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
          >
            <option value="">All entities</option>
            {targetTypes.map((tt) => (
              <option key={tt} value={tt}>
                {tt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="audit-action" className="text-sm font-medium text-slate-900">
            Action filter
          </label>
          <input
            id="audit-action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="event.updated"
            className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="audit-search" className="text-sm font-medium text-slate-900">
            Search actor / target / request ID
          </label>
          <input
            id="audit-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Filter logs
          </button>
        </div>
      </form>

      <ResponsiveTable
        caption={`Audit Events (${logs.length})`}
        rows={logs}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "when",
            header: "Timestamp",
            render: (row) => formatIstDateTime(row.createdAt),
          },
          {
            key: "action",
            header: "Action & Entity",
            render: (row) => (
              <div>
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                  {row.action}
                </code>
                <p className="text-xs text-slate-600">
                  {row.targetType} {row.targetId ? `(${row.targetId})` : ""}
                </p>
              </div>
            ),
          },
          {
            key: "actor",
            header: "Actor",
            render: (row) =>
              row.actor
                ? `${row.actor.name} (${row.actor.email})`
                : row.actorRole ?? "Anonymous/System",
          },
          {
            key: "metadata",
            header: "Metadata",
            render: (row) => (
              <pre className="whitespace-pre-wrap break-all text-xs text-slate-700">
                {row.metadata ? JSON.stringify(row.metadata) : "—"}
              </pre>
            ),
          },
        ]}
      />
    </div>
  );
}
