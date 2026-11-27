"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { ResponsiveTable, StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface MemberParticipationEventOption {
  id: string;
  title: string;
  slug: string;
}

export interface MemberParticipationUserOption {
  id: string;
  name: string;
  email: string;
  studentIdentifier: string | null;
}

export interface MemberParticipationRow {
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

export function MemberParticipationClient({
  memberType,
  initialEvents,
  initialParticipants,
  initialRecords,
}: {
  memberType: string;
  initialEvents: MemberParticipationEventOption[];
  initialParticipants: MemberParticipationUserOption[];
  initialRecords: MemberParticipationRow[];
}) {
  const hydrated = useHydrated();
  const [events, setEvents] = useState(initialEvents);
  const [participants, setParticipants] = useState(initialParticipants);
  const [records, setRecords] = useState(initialRecords);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [eventId, setEventId] = useState(initialEvents[0]?.id ?? "");
  const [userId, setUserId] = useState(initialParticipants[0]?.id ?? "");
  const [activityType, setActivityType] = useState("event_attendance");
  const [status, setStatus] =
    useState<MemberParticipationRow["status"]>("ATTENDED");
  const [points, setPoints] = useState("0");
  const [remarks, setRemarks] = useState("");

  const [syncEventId, setSyncEventId] = useState(initialEvents[0]?.id ?? "");
  const [syncPoints, setSyncPoints] = useState("10");

  const isVolunteer = memberType === "VOLUNTEER";

  async function reload(filterEventId?: string) {
    const qs = filterEventId
      ? `?eventId=${encodeURIComponent(filterEventId)}`
      : "";
    const data = await apiFetch<{
      events: MemberParticipationEventOption[];
      participants: MemberParticipationUserOption[];
      records: MemberParticipationRow[];
    }>(`/api/club/participation${qs}`);
    setEvents(data.events);
    setParticipants(data.participants);
    setRecords(data.records);
  }

  function startEdit(row: MemberParticipationRow) {
    setEditingId(row.id);
    setEventId(row.eventId ?? "");
    setUserId(row.userId);
    setActivityType(row.activityType);
    setStatus(row.status);
    setPoints(String(row.points));
    setRemarks(row.remarks ?? "");
  }

  function resetForm() {
    setEditingId(null);
    setActivityType("event_attendance");
    setStatus("ATTENDED");
    setPoints("0");
    setRemarks("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (editingId) {
        await apiFetch(`/api/club/participation/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify({
            activityType: activityType.trim(),
            status,
            points: isVolunteer ? 0 : Number(points),
            remarks: remarks.trim() || null,
          }),
        });
        setSuccess("Updated participation record.");
      } else {
        await apiFetch("/api/club/participation", {
          method: "POST",
          body: JSON.stringify({
            eventId,
            userId,
            activityType: activityType.trim(),
            status,
            points: isVolunteer ? 0 : Number(points),
            remarks: remarks.trim() || null,
          }),
        });
        setSuccess("Recorded event participation.");
      }
      resetForm();
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save participation"
      );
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
        "/api/club/participation/sync",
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
        `Synced ${result.createdCount} checked-in participants (${result.skippedCount} already recorded).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Participation Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Track attendance and participation points strictly for events assigned with{" "}
          <code>canTrackParticipation</code>.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      {events.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">
          You have no events assigned with participation tracking capability.
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <section
              aria-labelledby="club-part-form-heading"
              className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2
                  id="club-part-form-heading"
                  className="text-lg font-semibold text-slate-900"
                >
                  {editingId ? "Edit Participation Entry" : "Record Participation"}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-11 rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-900"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="mp-event" className="text-sm font-medium text-slate-900">
                    Assigned Event
                  </label>
                  <select
                    id="mp-event"
                    required
                    disabled={Boolean(editingId)}
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 disabled:bg-slate-100"
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="mp-user" className="text-sm font-medium text-slate-900">
                    Participant
                  </label>
                  <select
                    id="mp-user"
                    required
                    disabled={Boolean(editingId)}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 disabled:bg-slate-100"
                  >
                    <option value="">Select registered attendee...</option>
                    {participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.studentIdentifier ?? p.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="mp-status" className="text-sm font-medium text-slate-900">
                      Status
                    </label>
                    <select
                      id="mp-status"
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as MemberParticipationRow["status"])
                      }
                      className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                    >
                      <option value="REGISTERED">REGISTERED</option>
                      <option value="ATTENDED">ATTENDED</option>
                      <option value="COMPLETED">COMPLETED</option>
                      {!isVolunteer && <option value="AWARDED">AWARDED</option>}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mp-points" className="text-sm font-medium text-slate-900">
                      Points {isVolunteer ? "(0 for VOLUNTEER)" : ""}
                    </label>
                    <input
                      id="mp-points"
                      type="number"
                      min={0}
                      max={10000}
                      disabled={isVolunteer}
                      value={isVolunteer ? "0" : points}
                      onChange={(e) => setPoints(e.target.value)}
                      className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="mp-act" className="text-sm font-medium text-slate-900">
                    Activity label
                  </label>
                  <input
                    id="mp-act"
                    required
                    disabled={!hydrated || busy}
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
                  />
                </div>

                <div>
                  <label htmlFor="mp-remarks" className="text-sm font-medium text-slate-900">
                    Remarks (optional)
                  </label>
                  <input
                    id="mp-remarks"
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
                  {busy
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : "Record participation"}
                </button>
              </form>
            </section>

            <section
              aria-labelledby="club-part-sync-heading"
              className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2
                id="club-part-sync-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Bulk Sync Checked-In Attendees
              </h2>
              <p className="mt-1 text-sm text-slate-700">
                Award attendance entries to checked-in attendees on your assigned event (restricted to Organizing Team & Representative tiers).
              </p>

              {isVolunteer ? (
                <p className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  Bulk point sync is restricted to <strong>ORGANIZING_TEAM</strong> or{" "}
                  <strong>REPRESENTATIVE</strong> club members.
                </p>
              ) : (
                <form onSubmit={handleSync} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="mp-sync-ev" className="text-sm font-medium text-slate-900">
                      Assigned Event
                    </label>
                    <select
                      id="mp-sync-ev"
                      required
                      value={syncEventId}
                      onChange={(e) => setSyncEventId(e.target.value)}
                      className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
                    >
                      {events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mp-sync-pts" className="text-sm font-medium text-slate-900">
                      Points per checked-in attendee
                    </label>
                    <input
                      id="mp-sync-pts"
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
              )}
            </section>
          </div>

          <ResponsiveTable
            caption={`Recorded Participation (${records.length})`}
            rows={records}
            rowKey={(r) => r.id}
            emptyMessage="No participation records recorded for your assigned events yet."
            columns={[
              {
                key: "user",
                header: "Participant",
                render: (r) => (
                  <div>
                    <p className="font-semibold text-slate-900">{r.user.name}</p>
                    <p className="text-xs text-slate-600">
                      {r.user.studentIdentifier ?? r.user.email}
                    </p>
                  </div>
                ),
              },
              {
                key: "event",
                header: "Event & Activity",
                render: (r) => (
                  <div>
                    <p className="font-medium text-slate-900">
                      {r.event?.title ?? "Event"}
                    </p>
                    <p className="text-xs text-slate-600">{r.activityType}</p>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status & Points",
                render: (r) => `${r.status} · ${r.points} pts`,
              },
              {
                key: "when",
                header: "Recorded (IST)",
                render: (r) => formatIstDateTime(r.recordedAt),
              },
              {
                key: "actions",
                header: "Actions",
                render: (r) => (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEdit(r)}
                    className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
