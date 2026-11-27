"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { formatIstDate } from "@/lib/format/date";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface ScheduleRow {
  id: string;
  eventId: string | null;
  dayDate: string;
  startTime: string;
  endTime: string;
  title: string;
  description: string | null;
  venue: string | null;
  track: string | null;
  sortOrder: number;
  isPublished: boolean;
  event: { id: string; title: string } | null;
}

export function ScheduleManager({
  initialItems,
  events,
}: {
  initialItems: ScheduleRow[];
  events: Array<{ id: string; title: string }>;
}) {
  const hydrated = useHydrated();
  const [items, setItems] = useState(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduleRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [dayDate, setDayDate] = useState("2026-12-01");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:30");
  const [venue, setVenue] = useState("");
  const [track, setTrack] = useState("");
  const [eventId, setEventId] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isPublished, setIsPublished] = useState(false);

  async function reload() {
    const data = await apiFetch<{ items: ScheduleRow[] }>("/api/admin/schedule");
    setItems(data.items);
  }

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setDayDate("2026-12-01");
    setStartTime("10:00");
    setEndTime("11:30");
    setVenue("");
    setTrack("");
    setEventId("");
    setDescription("");
    setSortOrder("0");
    setIsPublished(false);
  }

  function startEdit(row: ScheduleRow) {
    setEditingId(row.id);
    setTitle(row.title);
    setDayDate(formatIstDate(row.dayDate));
    setStartTime(row.startTime);
    setEndTime(row.endTime);
    setVenue(row.venue ?? "");
    setTrack(row.track ?? "");
    setEventId(row.eventId ?? "");
    setDescription(row.description ?? "");
    setSortOrder(String(row.sortOrder));
    setIsPublished(row.isPublished);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        title,
        dayDate,
        startTime,
        endTime,
        venue: venue.trim() || null,
        track: track.trim() || null,
        eventId: eventId || null,
        description: description.trim() || null,
        sortOrder: Number(sortOrder),
        isPublished,
      };

      if (editingId) {
        await apiFetch(`/api/admin/schedule/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccess(`Updated schedule item "${title}".`);
      } else {
        await apiFetch("/api/admin/schedule", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccess(`Added schedule item "${title}".`);
      }
      resetForm();
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save schedule item");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish(row: ScheduleRow) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/schedule/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublished: !row.isPublished }),
      });
      await reload();
      setSuccess(
        `"${row.title}" ${!row.isPublished ? "published" : "unpublished"}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish toggle failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/schedule/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setSuccess(`Deleted schedule slot "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete slot");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Daily Schedule Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Organize the December 1–12, 2026 daily itinerary, tracks, venues, and linked festival events.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="schedule-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <h2 id="schedule-form-heading" className="text-lg font-semibold text-slate-900">
            {editingId ? "Edit Schedule Slot" : "Add Schedule Slot"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-11 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label htmlFor="sched-title" className="text-sm font-medium text-slate-900">
              Slot title
            </label>
            <input
              id="sched-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-date" className="text-sm font-medium text-slate-900">
              Day date
            </label>
            <input
              id="sched-date"
              type="date"
              min="2026-12-01"
              max="2026-12-12"
              required
              value={dayDate}
              onChange={(e) => setDayDate(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-start" className="text-sm font-medium text-slate-900">
              Start time (HH:MM)
            </label>
            <input
              id="sched-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-end" className="text-sm font-medium text-slate-900">
              End time (HH:MM)
            </label>
            <input
              id="sched-end"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-order" className="text-sm font-medium text-slate-900">
              Sort order
            </label>
            <input
              id="sched-order"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-venue" className="text-sm font-medium text-slate-900">
              Venue (optional)
            </label>
            <input
              id="sched-venue"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-track" className="text-sm font-medium text-slate-900">
              Track / Theme (optional)
            </label>
            <input
              id="sched-track"
              value={track}
              onChange={(e) => setTrack(e.target.value)}
              placeholder="Main Stage / Workshop"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="sched-event" className="text-sm font-medium text-slate-900">
              Linked event (optional)
            </label>
            <select
              id="sched-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="">Standalone schedule entry</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="sched-desc" className="text-sm font-medium text-slate-900">
              Notes / description (optional)
            </label>
            <textarea
              id="sched-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div className="flex items-center gap-3 md:col-span-3">
            <input
              id="sched-published"
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="sched-published" className="text-sm font-medium text-slate-900">
              Publish this schedule slot immediately
            </label>
          </div>

          <div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? "Saving..." : editingId ? "Update slot" : "Add schedule slot"}
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Festival Daily Schedule (${items.length} slots)`}
        rows={items}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "date",
            header: "Date & Time",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">
                  {formatIstDate(row.dayDate)}
                </p>
                <p className="text-xs text-slate-700">
                  {row.startTime} – {row.endTime}
                </p>
              </div>
            ),
          },
          {
            key: "title",
            header: "Title & Event",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                {row.event && (
                  <p className="text-xs text-emerald-800">
                    Event: {row.event.title}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "venue",
            header: "Venue / Track",
            render: (row) => (
              <span>
                {row.venue ?? "TBA"} {row.track ? `(${row.track})` : ""}
              </span>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-900">
                {row.isPublished ? "PUBLISHED" : "DRAFT"}
              </span>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(row)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => togglePublish(row)}
                  className="min-h-11 rounded border border-slate-400 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-200"
                >
                  {row.isPublished ? "Unpublish" : "Publish"}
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
        title="Delete schedule slot?"
        description={`Remove "${deleteTarget?.title ?? ""}" from the daily festival itinerary?`}
        confirmLabel="Delete slot"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
