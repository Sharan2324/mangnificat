"use client";

import { useState } from "react";
import {
  type MediaAssetOption,
  MediaUploadPicker,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "@/components/admin/admin-ui";
import {
  formatIstDateTime,
  formatIstDatetimeLocal,
  parseIstDatetimeLocalToIso,
} from "@/lib/format/date";

export interface MemberAssignedEventRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  category: string | null;
  venue: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number | null;
  teamSizeMin: number;
  teamSizeMax: number;
  publicationStatus: string;
  visibility: string;
  requiresApproval: boolean;
  bannerMediaId: string | null;
  _count: { registrations: number; scheduleItems: number };
  assignment: {
    responsibility: string;
    canManageEvent: boolean;
    canManageRegistrations: boolean;
    canTrackParticipation: boolean;
  } | null;
}

export function MemberEventsClient({
  memberType,
  initialEvents,
  initialAssets,
}: {
  memberType: string;
  initialEvents: MemberAssignedEventRow[];
  initialAssets: MediaAssetOption[];
}) {
  const [events, setEvents] = useState(initialEvents);
  const [assets, setAssets] = useState(initialAssets);
  const [editing, setEditing] = useState<MemberAssignedEventRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [subtitle, setSubtitle] = useState("");
  const [venue, setVenue] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [bannerMediaId, setBannerMediaId] = useState("");

  function openEdit(row: MemberAssignedEventRow) {
    setEditing(row);
    setSubtitle(row.subtitle ?? "");
    setVenue(row.venue ?? "");
    setCategory(row.category ?? "");
    setDescription(row.description);
    setStartsAt(formatIstDatetimeLocal(row.startsAt));
    setEndsAt(formatIstDatetimeLocal(row.endsAt));
    setCapacity(row.capacity !== null ? String(row.capacity) : "");
    setBannerMediaId(row.bannerMediaId ?? "");
    setError(null);
    setSuccess(null);
  }

  async function reload() {
    const data = await apiFetch<{ events: MemberAssignedEventRow[] }>(
      "/api/club/events"
    );
    setEvents(data.events);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const payload: Record<string, unknown> = {
        subtitle: subtitle.trim() || null,
        venue: venue.trim() || null,
        category: category.trim() || null,
        description: description.trim(),
        startsAt: parseIstDatetimeLocalToIso(startsAt),
        endsAt: parseIstDatetimeLocalToIso(endsAt),
        bannerMediaId: bannerMediaId || null,
      };
      if (memberType !== "VOLUNTEER") {
        payload.capacity = capacity.trim() ? Number(capacity) : null;
      }

      await apiFetch(`/api/club/events/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      await reload();
      setSuccess(`Updated operational details for "${editing.title}".`);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update event");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Assigned Event Operations
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Manage events assigned to your account. Operational editing requires the{" "}
          <code>canManageEvent</code> assignment flag.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      {editing && (
        <section
          aria-labelledby="member-edit-event-heading"
          className="rounded-lg border border-emerald-300 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="member-edit-event-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Update Assigned Event: {editing.title}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-11 rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSave} className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="m-ev-venue" className="text-sm font-medium text-slate-900">
                Venue
              </label>
              <input
                id="m-ev-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div>
              <label htmlFor="m-ev-category" className="text-sm font-medium text-slate-900">
                Category
              </label>
              <input
                id="m-ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div>
              <label htmlFor="m-ev-subtitle" className="text-sm font-medium text-slate-900">
                Subtitle
              </label>
              <input
                id="m-ev-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div>
              <label htmlFor="m-ev-cap" className="text-sm font-medium text-slate-900">
                Capacity{" "}
                {memberType === "VOLUNTEER" ? "(locked for VOLUNTEER)" : "(optional)"}
              </label>
              <input
                id="m-ev-cap"
                type="number"
                min={1}
                disabled={memberType === "VOLUNTEER"}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="m-ev-start" className="text-sm font-medium text-slate-900">
                Starts at (IST)
              </label>
              <input
                id="m-ev-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div>
              <label htmlFor="m-ev-end" className="text-sm font-medium text-slate-900">
                Ends at (IST)
              </label>
              <input
                id="m-ev-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="m-ev-desc" className="text-sm font-medium text-slate-900">
                Description
              </label>
              <textarea
                id="m-ev-desc"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>

            <div className="md:col-span-2">
              <MediaUploadPicker
                label="Event banner image"
                value={bannerMediaId}
                assets={assets}
                onChange={setBannerMediaId}
                onAssetUploaded={(a) => setAssets((prev) => [a, ...prev])}
                defaultPublic={editing.visibility === "PUBLIC"}
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? "Saving..." : "Save event updates"}
              </button>
            </div>
          </form>
        </section>
      )}

      <ResponsiveTable
        caption={`Assigned Events (${events.length})`}
        rows={events}
        rowKey={(row) => row.id}
        emptyMessage="No events are currently assigned to you."
        columns={[
          {
            key: "title",
            header: "Event",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                <p className="text-xs text-slate-600">
                  {row.assignment?.responsibility ?? "Assigned"} · /{row.slug}
                </p>
              </div>
            ),
          },
          {
            key: "when",
            header: "Schedule & Venue",
            render: (row) => (
              <div>
                <p>{formatIstDateTime(row.startsAt)}</p>
                <p className="text-xs text-slate-600">{row.venue ?? "Venue TBA"}</p>
              </div>
            ),
          },
          {
            key: "stats",
            header: "Status & Count",
            render: (row) =>
              `${row.publicationStatus} / ${row._count.registrations} regs`,
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) =>
              row.assignment?.canManageEvent ? (
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                >
                  Edit details
                </button>
              ) : (
                <span className="text-xs text-slate-500">Read-only</span>
              ),
          },
        ]}
      />
    </div>
  );
}
