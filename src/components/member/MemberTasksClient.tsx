"use client";

import { useState } from "react";
import { ResponsiveTable, StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface MemberTaskRow {
  id: string;
  code: string;
  label: string;
  notes: string | null;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  memberNotes: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  grantedBy: { id: string; name: string } | null;
}

export interface MemberEventAssignmentRow {
  id: string;
  eventId: string;
  responsibility: string;
  canManageEvent: boolean;
  canManageRegistrations: boolean;
  canTrackParticipation: boolean;
  event: {
    id: string;
    slug: string;
    title: string;
    venue: string | null;
    startsAt: string;
    publicationStatus: string;
  };
}

export function MemberTasksClient({
  membershipType,
  initialTasks,
  initialAssignments,
}: {
  membershipType: string;
  initialTasks: MemberTaskRow[];
  initialAssignments: MemberEventAssignmentRow[];
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [statusDraft, setStatusDraft] = useState<
    Record<string, MemberTaskRow["status"]>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function reload() {
    const data = await apiFetch<{ tasks: MemberTaskRow[] }>("/api/club/tasks");
    setTasks(data.tasks);
  }

  async function handleSaveTask(task: MemberTaskRow) {
    setBusyId(task.id);
    setError(null);
    setSuccess(null);
    try {
      const nextStatus = statusDraft[task.id] ?? task.status;
      const draftNote = notesDraft[task.id];
      const nextNotes =
        draftNote !== undefined
          ? draftNote.trim() || null
          : task.memberNotes;

      await apiFetch(`/api/club/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          memberNotes: nextNotes,
        }),
      });
      await reload();
      setStatusDraft((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setNotesDraft((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setSuccess(`Updated task "${task.label}" to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update task");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Assigned Tasks & Responsibilities
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Update progress on responsibilities assigned to your {membershipType} membership and inspect your assigned event duties.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section aria-labelledby="club-resp-tasks-heading" className="space-y-4">
        <h2 id="club-resp-tasks-heading" className="text-lg font-semibold text-slate-900">
          Organizing Club Tasks ({tasks.length})
        </h2>

        {tasks.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">
            No individual club responsibility tasks assigned yet.
          </div>
        ) : (
          <div className="space-y-4">
            {tasks.map((task) => {
              const currentStatus = statusDraft[task.id] ?? task.status;
              const currentNotes =
                notesDraft[task.id] ?? task.memberNotes ?? "";

              return (
                <article
                  key={task.id}
                  className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {task.label}{" "}
                        <code className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-700">
                          {task.code}
                        </code>
                      </h3>
                      {task.notes && (
                        <p className="mt-1 text-sm text-slate-700">{task.notes}</p>
                      )}
                      <p className="mt-1 text-xs text-slate-600">
                        {task.grantedBy ? `Assigned by ${task.grantedBy.name} · ` : ""}
                        Updated {formatIstDateTime(task.updatedAt)}
                        {task.completedAt
                          ? ` · Completed ${formatIstDateTime(task.completedAt)}`
                          : ""}
                      </p>
                    </div>
                    <span className="rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-900">
                      {task.status}
                    </span>
                  </div>

                  <div className="grid gap-3 md:grid-cols-[200px_1fr_auto] md:items-end">
                    <div>
                      <label
                        htmlFor={`status-${task.id}`}
                        className="text-xs font-medium text-slate-800"
                      >
                        Task status
                      </label>
                      <select
                        id={`status-${task.id}`}
                        value={currentStatus}
                        onChange={(e) =>
                          setStatusDraft((prev) => ({
                            ...prev,
                            [task.id]: e.target.value as MemberTaskRow["status"],
                          }))
                        }
                        className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`notes-${task.id}`}
                        className="text-xs font-medium text-slate-800"
                      >
                        Progress notes (optional)
                      </label>
                      <input
                        id={`notes-${task.id}`}
                        value={currentNotes}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({
                            ...prev,
                            [task.id]: e.target.value,
                          }))
                        }
                        placeholder="Add status update or handoff note"
                        className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 text-sm"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => handleSaveTask(task)}
                      className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {busyId === task.id ? "Saving..." : "Save progress"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ResponsiveTable
        caption={`Assigned Event Duties (${initialAssignments.length})`}
        rows={initialAssignments}
        rowKey={(row) => row.id}
        emptyMessage="No event assignments granted yet."
        columns={[
          {
            key: "event",
            header: "Event",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.event.title}</p>
                <p className="text-xs text-slate-600">
                  {formatIstDateTime(row.event.startsAt)} ·{" "}
                  {row.event.venue ?? "Venue TBA"}
                </p>
              </div>
            ),
          },
          {
            key: "role",
            header: "Duty Label",
            render: (row) => row.responsibility,
          },
          {
            key: "caps",
            header: "Permitted Scopes",
            render: (row) => {
              const caps: string[] = [];
              if (row.canManageEvent) caps.push("Event Ops");
              if (row.canManageRegistrations) caps.push("Check-in Desk");
              if (row.canTrackParticipation) caps.push("Participation");
              return caps.length > 0 ? caps.join(" · ") : "Read-only observer";
            },
          },
        ]}
      />
    </div>
  );
}
