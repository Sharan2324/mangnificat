"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  audience: "PUBLIC" | "STUDENTS" | "CLUB_MEMBERS" | "ALL_INTERNAL";
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  pinned: boolean;
  publishAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export function AnnouncementsManager({
  initialAnnouncements,
}: {
  initialAnnouncements: AnnouncementRow[];
}) {
  const hydrated = useHydrated();
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementRow | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] =
    useState<AnnouncementRow["priority"]>("NORMAL");
  const [audience, setAudience] =
    useState<AnnouncementRow["audience"]>("PUBLIC");
  const [status, setStatus] =
    useState<AnnouncementRow["status"]>("PUBLISHED");
  const [pinned, setPinned] = useState(false);

  async function reload() {
    const data = await apiFetch<{ announcements: AnnouncementRow[] }>(
      "/api/admin/announcements"
    );
    setAnnouncements(data.announcements);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/announcements", {
        method: "POST",
        body: JSON.stringify({
          title,
          body,
          priority,
          audience,
          status,
          pinned,
        }),
      });
      setTitle("");
      setBody("");
      setPinned(false);
      await reload();
      setSuccess("Announcement saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save announcement"
      );
    } finally {
      setBusy(false);
    }
  }

  async function patchAnnouncement(
    id: string,
    patch: { status?: AnnouncementRow["status"]; pinned?: boolean }
  ) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/announcements/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await reload();
      setSuccess("Announcement updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/announcements/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
      setSuccess("Announcement deleted.");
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
          Announcement Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Publish notices to the public website, students, club organizers, or internal staff.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="ann-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="ann-form-heading" className="text-lg font-semibold text-slate-900">
          Publish Announcement
        </h2>
        <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="md:col-span-3">
            <label htmlFor="ann-title" className="text-sm font-medium text-slate-900">
              Headline
            </label>
            <input
              id="ann-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="ann-body" className="text-sm font-medium text-slate-900">
              Announcement message
            </label>
            <textarea
              id="ann-body"
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="ann-priority" className="text-sm font-medium text-slate-900">
              Priority
            </label>
            <select
              id="ann-priority"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as AnnouncementRow["priority"])
              }
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="NORMAL">NORMAL</option>
              <option value="IMPORTANT">IMPORTANT</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>
          <div>
            <label htmlFor="ann-audience" className="text-sm font-medium text-slate-900">
              Audience
            </label>
            <select
              id="ann-audience"
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as AnnouncementRow["audience"])
              }
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="PUBLIC">PUBLIC</option>
              <option value="STUDENTS">STUDENTS</option>
              <option value="CLUB_MEMBERS">CLUB_MEMBERS</option>
              <option value="ALL_INTERNAL">ALL_INTERNAL</option>
            </select>
          </div>
          <div>
            <label htmlFor="ann-status" className="text-sm font-medium text-slate-900">
              Status
            </label>
            <select
              id="ann-status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as AnnouncementRow["status"])
              }
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="PUBLISHED">PUBLISHED</option>
              <option value="DRAFT">DRAFT</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
          <div className="flex items-center gap-3 md:col-span-3">
            <input
              id="ann-pinned"
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="ann-pinned" className="text-sm font-medium text-slate-900">
              Pin to top of announcements feed
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={!hydrated || busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Save announcement
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Announcements (${announcements.length})`}
        rows={announcements}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "title",
            header: "Announcement",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                <p className="text-xs text-slate-600">{row.body.slice(0, 100)}</p>
              </div>
            ),
          },
          {
            key: "meta",
            header: "Targeting",
            render: (row) => `${row.priority} / ${row.audience}`,
          },
          {
            key: "status",
            header: "Status",
            render: (row) =>
              `${row.status}${row.pinned ? " · Pinned" : ""}`,
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    patchAnnouncement(row.id, {
                      status:
                        row.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED",
                    })
                  }
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900"
                >
                  {row.status === "PUBLISHED" ? "Archive" : "Publish"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    patchAnnouncement(row.id, { pinned: !row.pinned })
                  }
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900"
                >
                  {row.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setDeleteTarget(row)}
                  className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900"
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
        title="Delete announcement?"
        description={`Remove "${deleteTarget?.title ?? ""}"?`}
        confirmLabel="Delete announcement"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
