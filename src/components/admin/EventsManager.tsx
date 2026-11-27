"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  formatIstDateTime,
  formatIstDatetimeLocal,
  parseIstDatetimeLocalToIso,
} from "@/lib/format/date";
import {
  ConfirmDialog,
  type MediaAssetOption,
  MediaUploadPicker,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";
import { EventEmailUpdatePanel } from "./EventEmailUpdatePanel";

export interface AdminEventRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  category: string | null;
  venue: string | null;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  capacity: number | null;
  teamSizeMin: number;
  teamSizeMax: number;
  publicationStatus: "DRAFT" | "PUBLISHED" | "CANCELLED" | "ARCHIVED";
  visibility: "PUBLIC" | "CLUB_ONLY" | "SELECTED_PARTICIPANTS";
  requiresApproval: boolean;
  clubId: string | null;
  bannerMediaId: string | null;
  club: { id: string; name: string } | null;
  _count: {
    registrations: number;
    assignments: number;
    scheduleItems: number;
    audienceParticipants: number;
  };
}

export interface SimpleOption {
  id: string;
  label: string;
}

export interface EventAssignmentRow {
  id: string;
  userId: string;
  responsibility: string;
  canManageEvent: boolean;
  canManageRegistrations: boolean;
  canTrackParticipation: boolean;
  isActive: boolean;
  user: { id: string; name: string; email: string };
}

export function EventsManager({
  initialEvents,
  clubs,
  users,
  initialAssets,
}: {
  initialEvents: AdminEventRow[];
  clubs: SimpleOption[];
  users: SimpleOption[];
  initialAssets: MediaAssetOption[];
}) {
  const hydrated = useHydrated();
  const [events, setEvents] = useState(initialEvents);
  const [assets, setAssets] = useState(initialAssets);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [emailUpdateEventId, setEmailUpdateEventId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminEventRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [venue, setVenue] = useState("");
  const [startsAt, setStartsAt] = useState("2026-12-01T10:00");
  const [endsAt, setEndsAt] = useState("2026-12-01T13:00");
  const [regOpensAt, setRegOpensAt] = useState("");
  const [regClosesAt, setRegClosesAt] = useState("");
  const [capacity, setCapacity] = useState("");
  const [teamSizeMin, setTeamSizeMin] = useState("1");
  const [teamSizeMax, setTeamSizeMax] = useState("1");
  const [publicationStatus, setPublicationStatus] =
    useState<AdminEventRow["publicationStatus"]>("DRAFT");
  const [visibility, setVisibility] =
    useState<AdminEventRow["visibility"]>("PUBLIC");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [clubId, setClubId] = useState("");
  const [bannerMediaId, setBannerMediaId] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Event coordinator assignment state
  const [assignEventId, setAssignEventId] = useState("");
  const [assignUserId, setAssignUserId] = useState("");
  const [assignResp, setAssignResp] = useState("");
  const [assignManageEvent, setAssignManageEvent] = useState(true);
  const [assignManageRegs, setAssignManageRegs] = useState(true);
  const [assignTrackPart, setAssignTrackPart] = useState(true);
  const [eventAssignments, setEventAssignments] = useState<EventAssignmentRow[]>([]);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [removeAssignTarget, setRemoveAssignTarget] = useState<{
    eventId: string;
    userId: string;
    userName: string;
    responsibility: string;
  } | null>(null);

  async function reloadEvents() {
    const data = await apiFetch<{ events: AdminEventRow[] }>("/api/admin/events");
    setEvents(data.events);
  }

  async function loadEventAssignments(targetEventId: string) {
    if (!targetEventId) {
      setEventAssignments([]);
      return;
    }
    setLoadingAssignments(true);
    try {
      const detail = await apiFetch<{
        event: { assignments?: EventAssignmentRow[] };
      }>(`/api/admin/events/${targetEventId}`);
      setEventAssignments(detail.event.assignments ?? []);
    } catch {
      setEventAssignments([]);
    } finally {
      setLoadingAssignments(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setSlug("");
    setTitle("");
    setSubtitle("");
    setDescription("");
    setCategory("");
    setVenue("");
    setStartsAt("2026-12-01T10:00");
    setEndsAt("2026-12-01T13:00");
    setRegOpensAt("");
    setRegClosesAt("");
    setCapacity("");
    setTeamSizeMin("1");
    setTeamSizeMax("1");
    setPublicationStatus("DRAFT");
    setVisibility("PUBLIC");
    setRequiresApproval(false);
    setClubId("");
    setBannerMediaId("");
    setSelectedUserIds([]);
  }

  async function startEdit(row: AdminEventRow) {
    setError(null);
    setSuccess(null);
    setEditingId(row.id);
    setSlug(row.slug);
    setTitle(row.title);
    setSubtitle(row.subtitle ?? "");
    setDescription(row.description);
    setCategory(row.category ?? "");
    setVenue(row.venue ?? "");
    setStartsAt(formatIstDatetimeLocal(row.startsAt));
    setEndsAt(formatIstDatetimeLocal(row.endsAt));
    setRegOpensAt(formatIstDatetimeLocal(row.registrationOpensAt));
    setRegClosesAt(formatIstDatetimeLocal(row.registrationClosesAt));
    setCapacity(row.capacity ? String(row.capacity) : "");
    setTeamSizeMin(String(row.teamSizeMin));
    setTeamSizeMax(String(row.teamSizeMax));
    setPublicationStatus(row.publicationStatus);
    setVisibility(row.visibility);
    setRequiresApproval(row.requiresApproval);
    setClubId(row.clubId ?? "");
    setBannerMediaId(row.bannerMediaId ?? "");
    setAssignEventId(row.id);

    try {
      const detail = await apiFetch<{
        event: {
          audienceParticipants?: Array<{ userId: string }>;
          assignments?: EventAssignmentRow[];
        };
      }>(`/api/admin/events/${row.id}`);
      setSelectedUserIds(
        detail.event.audienceParticipants?.map((p) => p.userId) ?? []
      );
      setEventAssignments(detail.event.assignments ?? []);
    } catch {
      setSelectedUserIds([]);
      setEventAssignments([]);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        slug,
        title,
        subtitle: subtitle.trim() || undefined,
        description,
        category: category.trim() || undefined,
        venue: venue.trim() || undefined,
        startsAt: parseIstDatetimeLocalToIso(startsAt),
        endsAt: parseIstDatetimeLocalToIso(endsAt),
        registrationOpensAt: regOpensAt
          ? parseIstDatetimeLocalToIso(regOpensAt) ?? null
          : null,
        registrationClosesAt: regClosesAt
          ? parseIstDatetimeLocalToIso(regClosesAt) ?? null
          : null,
        capacity: capacity ? Number(capacity) : null,
        teamSizeMin: Number(teamSizeMin),
        teamSizeMax: Number(teamSizeMax),
        publicationStatus,
        visibility,
        requiresApproval,
        clubId: clubId || null,
        bannerMediaId: bannerMediaId || null,
        selectedParticipantIds:
          visibility === "SELECTED_PARTICIPANTS" ? selectedUserIds : undefined,
      };

      if (editingId) {
        await apiFetch(`/api/admin/events/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccess(`Updated event "${title}".`);
      } else {
        await apiFetch("/api/admin/events", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            registrationOpensAt: regOpensAt
              ? parseIstDatetimeLocalToIso(regOpensAt)
              : undefined,
            registrationClosesAt: regClosesAt
              ? parseIstDatetimeLocalToIso(regClosesAt)
              : undefined,
            capacity: capacity ? Number(capacity) : undefined,
            clubId: clubId || undefined,
            bannerMediaId: bannerMediaId || undefined,
          }),
        });
        setSuccess(`Created event "${title}".`);
      }
      resetForm();
      await reloadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setBusy(false);
    }
  }

  async function quickUpdateStatus(
    row: AdminEventRow,
    nextStatus: AdminEventRow["publicationStatus"]
  ) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/events/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ publicationStatus: nextStatus }),
      });
      await reloadEvents();
      setSuccess(`Event "${row.title}" status updated to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/events/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setSuccess(`Deleted event "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await reloadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignMember(e: React.FormEvent) {
    e.preventDefault();
    if (!assignEventId || !assignUserId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/events/${assignEventId}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          userId: assignUserId,
          responsibility: assignResp,
          canManageEvent: assignManageEvent,
          canManageRegistrations: assignManageRegs,
          canTrackParticipation: assignTrackPart,
        }),
      });
      setAssignResp("");
      await Promise.all([reloadEvents(), loadEventAssignments(assignEventId)]);
      setSuccess("Event coordinator assignment saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemoveAssignment() {
    if (!removeAssignTarget) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(
        `/api/admin/events/${removeAssignTarget.eventId}/assignments`,
        {
          method: "DELETE",
          body: JSON.stringify({ userId: removeAssignTarget.userId }),
        }
      );
      const removedEventId = removeAssignTarget.eventId;
      const removedUserName = removeAssignTarget.userName;
      setRemoveAssignTarget(null);
      await Promise.all([reloadEvents(), loadEventAssignments(removedEventId)]);
      setSuccess(`Removed coordinator "${removedUserName}" from event.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove coordinator");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Event Management</h1>
        <p className="mt-1 text-sm text-slate-700">
          Create and manage Magnificate events, per-event visibility rules, banners, capacities, and coordinator assignments.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="event-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="event-form-heading" className="text-lg font-semibold text-slate-900">
            {editingId ? "Edit Event" : "Create Event"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-11 items-center rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="event-title" className="text-sm font-medium text-slate-900">
              Event title
            </label>
            <input
              id="event-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-slug" className="text-sm font-medium text-slate-900">
              URL slug (kebab-case)
            </label>
            <input
              id="event-slug"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="christmas-carol-night"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-subtitle" className="text-sm font-medium text-slate-900">
              Subtitle (optional)
            </label>
            <input
              id="event-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="event-category" className="text-sm font-medium text-slate-900">
                Category
              </label>
              <input
                id="event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Cultural / Tech / Arts"
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="event-venue" className="text-sm font-medium text-slate-900">
                Venue
              </label>
              <input
                id="event-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Main Auditorium"
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="event-description" className="text-sm font-medium text-slate-900">
              Description
            </label>
            <textarea
              id="event-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-starts" className="text-sm font-medium text-slate-900">
              Starts at
            </label>
            <input
              id="event-starts"
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-ends" className="text-sm font-medium text-slate-900">
              Ends at
            </label>
            <input
              id="event-ends"
              type="datetime-local"
              required
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-reg-opens" className="text-sm font-medium text-slate-900">
              Registration opens (optional)
            </label>
            <input
              id="event-reg-opens"
              type="datetime-local"
              value={regOpensAt}
              onChange={(e) => setRegOpensAt(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div>
            <label htmlFor="event-reg-closes" className="text-sm font-medium text-slate-900">
              Registration closes (optional)
            </label>
            <input
              id="event-reg-closes"
              type="datetime-local"
              value={regClosesAt}
              onChange={(e) => setRegClosesAt(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="event-capacity" className="text-sm font-medium text-slate-900">
                Capacity
              </label>
              <input
                id="event-capacity"
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Unlimited"
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="event-team-min" className="text-sm font-medium text-slate-900">
                Min team
              </label>
              <input
                id="event-team-min"
                type="number"
                min={1}
                max={20}
                value={teamSizeMin}
                onChange={(e) => setTeamSizeMin(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="event-team-max" className="text-sm font-medium text-slate-900">
                Max team
              </label>
              <input
                id="event-team-max"
                type="number"
                min={1}
                max={20}
                value={teamSizeMax}
                onChange={(e) => setTeamSizeMax(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="event-status" className="text-sm font-medium text-slate-900">
                Publication status
              </label>
              <select
                id="event-status"
                value={publicationStatus}
                onChange={(e) =>
                  setPublicationStatus(e.target.value as AdminEventRow["publicationStatus"])
                }
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>
            <div>
              <label htmlFor="event-visibility" className="text-sm font-medium text-slate-900">
                Visibility rule
              </label>
              <select
                id="event-visibility"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as AdminEventRow["visibility"])
                }
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
              >
                <option value="PUBLIC">PUBLIC</option>
                <option value="CLUB_ONLY">CLUB_ONLY</option>
                <option value="SELECTED_PARTICIPANTS">SELECTED_PARTICIPANTS</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="event-club" className="text-sm font-medium text-slate-900">
              Host club (optional)
            </label>
            <select
              id="event-club"
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="">All clubs / General platform</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 pt-6">
            <input
              id="event-approval"
              type="checkbox"
              checked={requiresApproval}
              onChange={(e) => setRequiresApproval(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="event-approval" className="text-sm font-medium text-slate-900">
              Require organizer approval for registrations
            </label>
          </div>

          {visibility === "SELECTED_PARTICIPANTS" && (
            <div className="md:col-span-2">
              <label
                htmlFor="event-selected-users"
                className="text-sm font-medium text-slate-900"
              >
                Allowed participants (for SELECTED_PARTICIPANTS visibility)
              </label>
              <select
                id="event-selected-users"
                multiple
                value={selectedUserIds}
                onChange={(e) =>
                  setSelectedUserIds(
                    Array.from(e.target.selectedOptions).map((o) => o.value)
                  )
                }
                className="mt-1 h-32 w-full rounded-md border border-slate-400 bg-white p-2 text-sm text-slate-900"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="md:col-span-2">
            <MediaUploadPicker
              label="Event banner image (optional)"
              value={bannerMediaId}
              assets={assets}
              onChange={setBannerMediaId}
              onAssetUploaded={(asset) => setAssets((prev) => [asset, ...prev])}
              defaultPublic={true}
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy ? "Saving..." : editingId ? "Update event" : "Create event"}
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Events Directory (${events.length})`}
        rows={events}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "title",
            header: "Event",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                <p className="text-xs text-slate-600">/{row.slug}</p>
              </div>
            ),
          },
          {
            key: "when",
            header: "Schedule & Venue",
            render: (row) => (
              <div>
                <p>{formatIstDateTime(row.startsAt)}</p>
                <p className="text-xs text-slate-600">{row.venue ?? "TBA"}</p>
              </div>
            ),
          },
          {
            key: "rules",
            header: "Status & Visibility",
            render: (row) => (
              <div className="space-y-1">
                <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-900">
                  {row.publicationStatus}
                </span>{" "}
                <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900">
                  {row.visibility}
                </span>
              </div>
            ),
          },
          {
            key: "counts",
            header: "Registrations",
            render: (row) => (
              <span>
                {row._count.registrations}
                {row.capacity ? ` / ${row.capacity}` : ""} ({row._count.assignments} staff)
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
                  onClick={() => setEmailUpdateEventId(row.id)}
                  className="min-h-11 rounded border border-blue-300 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                >
                  Send Email Update
                </button>
                {row.publicationStatus !== "PUBLISHED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => quickUpdateStatus(row, "PUBLISHED")}
                    className="min-h-11 rounded bg-emerald-800 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    Publish
                  </button>
                )}
                {row.publicationStatus !== "ARCHIVED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => quickUpdateStatus(row, "ARCHIVED")}
                    className="min-h-11 rounded border border-slate-400 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-200"
                  >
                    Archive
                  </button>
                )}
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

      {emailUpdateEventId && (
        <EventEmailUpdatePanel
          key={emailUpdateEventId}
          eventId={emailUpdateEventId}
          onClose={() => setEmailUpdateEventId(null)}
        />
      )}

      <section
        aria-labelledby="event-assign-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="event-assign-heading" className="text-lg font-semibold text-slate-900">
          Assign Event Coordinator / Organizer
        </h2>
        <form onSubmit={handleAssignMember} className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="assign-event" className="text-sm font-medium text-slate-900">
              Event
            </label>
            <select
              id="assign-event"
              required
              disabled={!hydrated || busy}
              value={assignEventId}
              onChange={(e) => {
                const nextEventId = e.target.value;
                setAssignEventId(nextEventId);
                void loadEventAssignments(nextEventId);
              }}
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
            <label htmlFor="assign-user" className="text-sm font-medium text-slate-900">
              User
            </label>
            <select
              id="assign-user"
              required
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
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
            <label htmlFor="assign-resp" className="text-sm font-medium text-slate-900">
              Responsibility label
            </label>
            <input
              id="assign-resp"
              required
              value={assignResp}
              onChange={(e) => setAssignResp(e.target.value)}
              placeholder="Stage Coordinator"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="flex flex-wrap gap-6 md:col-span-3">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={assignManageEvent}
                onChange={(e) => setAssignManageEvent(e.target.checked)}
                className="h-4 w-4"
              />
              Can manage event details
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={assignManageRegs}
                onChange={(e) => setAssignManageRegs(e.target.checked)}
                className="h-4 w-4"
              />
              Can manage registrations
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={assignTrackPart}
                onChange={(e) => setAssignTrackPart(e.target.checked)}
                className="h-4 w-4"
              />
              Can track participation
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              Assign to event
            </button>
          </div>
        </form>

        {assignEventId && (
          <div className="mt-6 space-y-3 border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-slate-900">
              {loadingAssignments
                ? "Loading assigned coordinators..."
                : `Configured Coordinators (${eventAssignments.length})`}
            </h3>
            <ResponsiveTable
              caption="Assigned Coordinators for Selected Event"
              rows={eventAssignments}
              rowKey={(a) => a.id}
              emptyMessage="No coordinators assigned to this event yet."
              columns={[
                {
                  key: "user",
                  header: "Coordinator",
                  render: (a) => `${a.user.name} (${a.user.email})`,
                },
                {
                  key: "resp",
                  header: "Responsibility",
                  render: (a) => a.responsibility,
                },
                {
                  key: "caps",
                  header: "Capabilities",
                  render: (a) =>
                    [
                      a.canManageEvent ? "Event" : null,
                      a.canManageRegistrations ? "Registrations" : null,
                      a.canTrackParticipation ? "Participation" : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Read-only",
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (a) => (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!hydrated || busy}
                        onClick={() => {
                          setAssignUserId(a.userId);
                          setAssignResp(a.responsibility);
                          setAssignManageEvent(a.canManageEvent);
                          setAssignManageRegs(a.canManageRegistrations);
                          setAssignTrackPart(a.canTrackParticipation);
                        }}
                        className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={!hydrated || busy}
                        onClick={() =>
                          setRemoveAssignTarget({
                            eventId: assignEventId,
                            userId: a.userId,
                            userName: a.user.name,
                            responsibility: a.responsibility,
                          })
                        }
                        className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
                      >
                        Remove
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(removeAssignTarget)}
        title="Remove event coordinator?"
        description={`Unassign ${removeAssignTarget?.userName ?? ""} (${removeAssignTarget?.responsibility ?? ""}) from this event?`}
        confirmLabel="Remove coordinator"
        destructive={true}
        busy={busy}
        onCancel={() => setRemoveAssignTarget(null)}
        onConfirm={confirmRemoveAssignment}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title ?? ""}"? Events with registrations cannot be deleted and must be archived instead.`}
        confirmLabel="Delete event"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
