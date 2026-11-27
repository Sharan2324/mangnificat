"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { formatIstDateTime } from "@/lib/format/date";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface ParticipationRow {
  id: string;
  userId: string;
  eventId: string | null;
  activityType: string;
  status: "REGISTERED" | "ATTENDED" | "COMPLETED" | "AWARDED";
  points: number;
  remarks: string | null;
  recordedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    studentIdentifier: string | null;
  };
  event: { id: string; title: string } | null;
}

export interface ParticipationSummaryRow {
  userId: string;
  user: { id: string; name: string; email: string; department: string | null } | null;
  totalPoints: number;
  activityCount: number;
}

export function ParticipationManager({
  initialRecords,
  initialSummary,
  events,
  users,
}: {
  initialRecords: ParticipationRow[];
  initialSummary: ParticipationSummaryRow[];
  events: Array<{ id: string; title: string }>;
  users: Array<{ id: string; label: string }>;
}) {
  const hydrated = useHydrated();
  const [records, setRecords] = useState(initialRecords);
  const [summary, setSummary] = useState(initialSummary);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ParticipationRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [userId, setUserId] = useState("");
  const [eventId, setEventId] = useState("");
  const [activityType, setActivityType] = useState("event_attendance");
  const [status, setStatus] = useState<ParticipationRow["status"]>("ATTENDED");
  const [points, setPoints] = useState("10");
  const [remarks, setRemarks] = useState("");

  const [syncEventId, setSyncEventId] = useState("");
  const [syncPoints, setSyncPoints] = useState("10");

  async function reload() {
    const data = await apiFetch<{
      records: ParticipationRow[];
      summary: ParticipationSummaryRow[];
    }>("/api/admin/participation");
    setRecords(data.records);
    setSummary(data.summary);
  }

  function resetRecordForm() {
    setEditingRecordId(null);
    setUserId("");
    setEventId("");
    setActivityType("event_attendance");
    setStatus("ATTENDED");
    setPoints("10");
    setRemarks("");
  }

  function startEditRecord(row: ParticipationRow) {
    setEditingRecordId(row.id);
    setUserId(row.userId);
    setEventId(row.eventId ?? "");
    setActivityType(row.activityType);
    setStatus(row.status);
    setPoints(String(row.points));
    setRemarks(row.remarks ?? "");
    setError(null);
    setSuccess(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (editingRecordId) {
        await apiFetch(`/api/admin/participation/${editingRecordId}`, {
          method: "PATCH",
          body: JSON.stringify({
            activityType,
            status,
            points: Number(points),
            remarks: remarks.trim() || null,
          }),
        });
        resetRecordForm();
        await reload();
        setSuccess("Participation record updated.");
      } else {
        await apiFetch("/api/admin/participation", {
          method: "POST",
          body: JSON.stringify({
            userId,
            eventId: eventId || null,
            activityType,
            status,
            points: Number(points),
            remarks: remarks.trim() || null,
          }),
        });
        setRemarks("");
        await reload();
        setSuccess("Participation record added.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save record");
    } finally {
      setBusy(false);
    }
  }

  async function handleSync(e: React.FormEvent) {
    e.preventDefault();
    if (!syncEventId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await apiFetch<{ createdCount: number; skippedCount: number }>(
        "/api/admin/participation/sync",
        {
          method: "POST",
          body: JSON.stringify({
            eventId: syncEventId,
            points: Number(syncPoints),
          }),
        }
      );
      await reload();
      setSuccess(
        `Synced checked-in attendees: created ${result.createdCount}, skipped ${result.skippedCount} already recorded.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/participation/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
      setSuccess("Participation entry removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Participation Tracking
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Record student attendance, awards, and points across festival events and sync checked-in registrations.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="part-create-heading"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="part-create-heading" className="text-lg font-semibold text-slate-900">
              {editingRecordId
                ? "Edit Participation Entry"
                : "Record Participation Entry"}
            </h2>
            {editingRecordId && (
              <button
                type="button"
                onClick={resetRecordForm}
                className="min-h-11 rounded border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
              >
                Cancel edit
              </button>
            )}
          </div>
          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            <div>
              <label htmlFor="part-user" className="text-sm font-medium text-slate-900">
                Participant
              </label>
              <select
                id="part-user"
                required
                disabled={Boolean(editingRecordId)}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 disabled:bg-slate-100"
              >
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="part-event" className="text-sm font-medium text-slate-900">
                Event (optional)
              </label>
              <select
                id="part-event"
                disabled={Boolean(editingRecordId)}
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 disabled:bg-slate-100"
              >
                <option value="">General activity</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="part-type" className="text-sm font-medium text-slate-900">
                  Activity type
                </label>
                <input
                  id="part-type"
                  required
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="part-status" className="text-sm font-medium text-slate-900">
                  Status
                </label>
                <select
                  id="part-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as ParticipationRow["status"])
                  }
                  className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                >
                  <option value="REGISTERED">REGISTERED</option>
                  <option value="ATTENDED">ATTENDED</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="AWARDED">AWARDED</option>
                </select>
              </div>
              <div>
                <label htmlFor="part-points" className="text-sm font-medium text-slate-900">
                  Points
                </label>
                <input
                  id="part-points"
                  type="number"
                  min={0}
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label htmlFor="part-remarks" className="text-sm font-medium text-slate-900">
                Remarks (optional)
              </label>
              <input
                id="part-remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {editingRecordId ? "Update entry" : "Add record"}
            </button>
          </form>
        </section>

        <section
          aria-labelledby="part-sync-heading"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 id="part-sync-heading" className="text-lg font-semibold text-slate-900">
            Sync Checked-In Registrations
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            Automatically grant participation credit to every checked-in attendee for a given event without duplicating existing entries.
          </p>
          <form onSubmit={handleSync} className="mt-4 space-y-3">
            <div>
              <label htmlFor="sync-event" className="text-sm font-medium text-slate-900">
                Event
              </label>
              <select
                id="sync-event"
                required
                value={syncEventId}
                onChange={(e) => setSyncEventId(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="">Select event...</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sync-points" className="text-sm font-medium text-slate-900">
                Default points per attendee
              </label>
              <input
                id="sync-points"
                type="number"
                min={0}
                max={1000}
                value={syncPoints}
                onChange={(e) => setSyncPoints(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              Sync checked-in attendees
            </button>
          </form>
        </section>
      </div>

      <ResponsiveTable
        caption={`Top Participant Totals (${summary.length})`}
        rows={summary}
        rowKey={(row) => row.userId}
        columns={[
          {
            key: "user",
            header: "Participant",
            render: (row) =>
              row.user ? `${row.user.name} (${row.user.email})` : row.userId,
          },
          {
            key: "count",
            header: "Activities",
            render: (row) => row.activityCount,
          },
          {
            key: "points",
            header: "Total Points",
            render: (row) => (
              <strong className="text-slate-900">{row.totalPoints}</strong>
            ),
          },
        ]}
      />

      <ResponsiveTable
        caption={`Participation Log (${records.length})`}
        rows={records}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "student",
            header: "Student",
            render: (row) => `${row.user.name} (${row.user.email})`,
          },
          {
            key: "activity",
            header: "Activity / Event",
            render: (row) => (
              <div>
                <p className="font-medium text-slate-900">{row.activityType}</p>
                {row.event && (
                  <p className="text-xs text-slate-600">{row.event.title}</p>
                )}
              </div>
            ),
          },
          {
            key: "status",
            header: "Status & Points",
            render: (row) => `${row.status} — ${row.points} pts`,
          },
          {
            key: "when",
            header: "Recorded",
            render: (row) => formatIstDateTime(row.recordedAt),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => startEditRecord(row)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDeleteTarget(row)}
                  className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete participation entry?"
        description={`Remove the ${deleteTarget?.points ?? 0} pt record for "${deleteTarget?.user.name ?? ""}"?`}
        confirmLabel="Delete entry"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
