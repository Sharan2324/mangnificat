"use client";

import { useState } from "react";
import { formatIstDateTime } from "@/lib/format/date";
import { ConfirmDialog, StatusBanner, apiFetch } from "./admin-ui";

export interface LetterModerationRow {
  id: string;
  recipientLabel: string;
  title: string | null;
  body: string;
  moodTag: string | null;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  moderatedAt: string | null;
  moderationNotes: string | null;
  publishedAt: string | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    email: string;
    studentIdentifier: string | null;
  };
}

export function LettersModerationManager({
  initialLetters,
}: {
  initialLetters: LetterModerationRow[];
}) {
  const [letters, setLetters] = useState(initialLetters);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LetterModerationRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function reload(filter = statusFilter) {
    const qs = filter ? `?status=${encodeURIComponent(filter)}` : "";
    const data = await apiFetch<{ letters: LetterModerationRow[] }>(
      `/api/admin/letters${qs}`
    );
    setLetters(data.letters);
  }

  async function moderate(
    letterId: string,
    decision: "APPROVED" | "REJECTED"
  ) {
    setBusyId(letterId);
    setError(null);
    setSuccess(null);
    try {
      const notes = notesById[letterId]?.trim();
      await apiFetch(`/api/admin/letters/${letterId}/moderate`, {
        method: "PATCH",
        body: JSON.stringify({
          status: decision,
          ...(notes ? { moderationNotes: notes } : {}),
        }),
      });
      await reload();
      setSuccess(`Letter marked ${decision}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation failed");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDeleteLetter() {
    if (!deleteTarget) return;
    const deletedId = deleteTarget.id;
    setBusyId(deletedId);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/admin/letters/${deletedId}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      setLetters((prev) => prev.filter((item) => item.id !== deletedId));
      setSuccess("Unsent letter deleted.");
      void reload().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Unsent Letters Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Review student-submitted Unsent Letters prior to anonymous publication. Moderator access to author identity is audit-logged.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label htmlFor="letters-filter" className="text-sm font-medium text-slate-900">
            Filter moderation status
          </label>
          <select
            id="letters-filter"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value;
              setStatusFilter(next);
              reload(next);
            }}
            className="form-control mt-1 rounded-md border border-slate-400 bg-white px-3 py-2"
          >
            <option value="">All statuses</option>
            <option value="PENDING">PENDING review</option>
            <option value="APPROVED">APPROVED (publicly anonymous)</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>
      </div>

      {letters.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-700">
          No Unsent Letters match the current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {letters.map((letter) => (
            <article
              key={letter.id}
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    To: {letter.recipientLabel}
                    {letter.title ? ` — "${letter.title}"` : ""}
                  </p>
                  <p className="text-xs text-slate-700">
                    Private author: {letter.author.name} ({letter.author.email}
                    {letter.author.studentIdentifier
                      ? `, ${letter.author.studentIdentifier}`
                      : ""}
                    ) · Submitted {formatIstDateTime(letter.createdAt)}
                  </p>
                </div>
                <span className="rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-900">
                  {letter.moderationStatus}
                </span>
              </div>

              <p className="whitespace-pre-wrap text-sm text-slate-900">
                {letter.body}
              </p>

              <div className="grid gap-3 pt-2 md:grid-cols-[1fr_auto] md:items-end">
                <div>
                  <label
                    htmlFor={`note-${letter.id}`}
                    className="text-xs font-medium text-slate-800"
                  >
                    Moderator note (optional)
                  </label>
                  <input
                    id={`note-${letter.id}`}
                    value={notesById[letter.id] ?? letter.moderationNotes ?? ""}
                    onChange={(e) =>
                      setNotesById((prev) => ({
                        ...prev,
                        [letter.id]: e.target.value,
                      }))
                    }
                    className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === letter.id}
                    onClick={() => moderate(letter.id, "APPROVED")}
                    className="inline-flex min-h-11 items-center rounded-md bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    Approve & publish anonymously
                  </button>
                  <button
                    type="button"
                    disabled={busyId === letter.id}
                    onClick={() => moderate(letter.id, "REJECTED")}
                    className="inline-flex min-h-11 items-center rounded-md border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === letter.id}
                    onClick={() => setDeleteTarget(letter)}
                    className="inline-flex min-h-11 items-center rounded-md border border-red-400 bg-white px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-50 disabled:opacity-60"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Unsent Letter?"
        description={`Permanently delete the letter addressed to "${deleteTarget?.recipientLabel ?? ""}"? This action is audit-logged and irreversible.`}
        confirmLabel="Delete letter"
        destructive={true}
        busy={Boolean(busyId && deleteTarget && busyId === deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteLetter}
      />
    </div>
  );
}
