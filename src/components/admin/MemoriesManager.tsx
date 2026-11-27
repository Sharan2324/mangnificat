"use client";

import { useState } from "react";
import {
  ConfirmDialog,
  type MediaAssetOption,
  MediaUploadPicker,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface MemoryRow {
  id: string;
  title: string;
  story: string;
  yearOrTag: string | null;
  mediaAssetId: string | null;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  isFeatured: boolean;
  createdAt: string;
  author: { name: string; email: string };
}

export function MemoriesManager({
  initialItems,
  initialAssets,
}: {
  initialItems: MemoryRow[];
  initialAssets: MediaAssetOption[];
}) {
  const [items, setItems] = useState(initialItems);
  const [assets, setAssets] = useState(initialAssets);
  const [deleteTarget, setDeleteTarget] = useState<MemoryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [yearOrTag, setYearOrTag] = useState("2025");
  const [story, setStory] = useState("");
  const [mediaAssetId, setMediaAssetId] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);

  async function reload() {
    const data = await apiFetch<{ items: MemoryRow[] }>("/api/admin/memories");
    setItems(data.items);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/memories", {
        method: "POST",
        body: JSON.stringify({
          title,
          story,
          yearOrTag: yearOrTag.trim() || null,
          mediaAssetId: mediaAssetId || null,
          moderationStatus: "APPROVED",
          isFeatured,
        }),
      });
      setTitle("");
      setStory("");
      setMediaAssetId("");
      setIsFeatured(false);
      await reload();
      setSuccess("Memory story saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create memory");
    } finally {
      setBusy(false);
    }
  }

  async function updateMemory(
    id: string,
    patch: {
      moderationStatus?: "PENDING" | "APPROVED" | "REJECTED";
      isFeatured?: boolean;
    }
  ) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/memories/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await reload();
      setSuccess("Memory updated.");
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
      await apiFetch(`/api/admin/memories/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
      setSuccess("Memory deleted.");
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
          Memories Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Publish and moderate campus Christmas memories and archive highlights.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="mem-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="mem-form-heading" className="text-lg font-semibold text-slate-900">
          Add Memory Story
        </h2>
        <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="memory-title" className="text-sm font-medium text-slate-900">
              Memory title
            </label>
            <input
              id="memory-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="memory-year" className="text-sm font-medium text-slate-900">
              Year / Tag (optional)
            </label>
            <input
              id="memory-year"
              value={yearOrTag}
              onChange={(e) => setYearOrTag(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="memory-story" className="text-sm font-medium text-slate-900">
              Story
            </label>
            <textarea
              id="memory-story"
              required
              rows={3}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <MediaUploadPicker
              label="Optional photo attachment"
              value={mediaAssetId}
              assets={assets}
              onChange={setMediaAssetId}
              onAssetUploaded={(asset) => setAssets((prev) => [asset, ...prev])}
              defaultPublic={true}
            />
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <input
              id="memory-featured"
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="memory-featured" className="text-sm font-medium text-slate-900">
              Feature on memories chronicle
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Save memory
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Campus Memories (${items.length})`}
        rows={items}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "title",
            header: "Memory",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                <p className="text-xs text-slate-600">
                  {row.yearOrTag ?? "General"} · By {row.author.name}
                </p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Moderation & Feature",
            render: (row) =>
              `${row.moderationStatus}${row.isFeatured ? " · Featured" : ""}`,
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                {row.moderationStatus !== "APPROVED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      updateMemory(row.id, { moderationStatus: "APPROVED" })
                    }
                    className="min-h-11 rounded bg-emerald-800 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Approve
                  </button>
                )}
                {row.moderationStatus !== "REJECTED" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      updateMemory(row.id, { moderationStatus: "REJECTED" })
                    }
                    className="min-h-11 rounded border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-900"
                  >
                    Reject
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    updateMemory(row.id, { isFeatured: !row.isFeatured })
                  }
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900"
                >
                  {row.isFeatured ? "Unfeature" : "Feature"}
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
        title="Delete memory?"
        description={`Remove "${deleteTarget?.title ?? ""}" from Memories?`}
        confirmLabel="Delete memory"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
