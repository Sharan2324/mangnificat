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

export interface GalleryRow {
  id: string;
  title: string;
  caption: string | null;
  category: string | null;
  mediaAssetId: string;
  eventId: string | null;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  isFeatured: boolean;
  sortOrder: number;
  mediaAsset: { id: string; originalFilename: string; mimeType: string };
  event: { id: string; title: string } | null;
}

export function GalleryManager({
  initialItems,
  initialAssets,
  events,
}: {
  initialItems: GalleryRow[];
  initialAssets: MediaAssetOption[];
  events: Array<{ id: string; title: string }>;
}) {
  const [items, setItems] = useState(initialItems);
  const [assets, setAssets] = useState(initialAssets);
  const [deleteTarget, setDeleteTarget] = useState<GalleryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("");
  const [mediaAssetId, setMediaAssetId] = useState("");
  const [eventId, setEventId] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState("0");

  async function reload() {
    const data = await apiFetch<{ items: GalleryRow[] }>("/api/admin/gallery");
    setItems(data.items);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!mediaAssetId) {
      setError("Select or upload a media file before saving the gallery item.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/admin/gallery", {
        method: "POST",
        body: JSON.stringify({
          title,
          caption: caption.trim() || null,
          category: category.trim() || null,
          mediaAssetId,
          eventId: eventId || null,
          moderationStatus: "APPROVED",
          isFeatured,
          sortOrder: Number(sortOrder),
        }),
      });
      setTitle("");
      setCaption("");
      setCategory("");
      setIsFeatured(false);
      await reload();
      setSuccess("Gallery item created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item");
    } finally {
      setBusy(false);
    }
  }

  async function updateItem(
    id: string,
    patch: {
      moderationStatus?: "PENDING" | "APPROVED" | "REJECTED";
      isFeatured?: boolean;
    }
  ) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/gallery/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await reload();
      setSuccess("Gallery item updated.");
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
      await apiFetch(`/api/admin/gallery/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
      setSuccess("Gallery item deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Gallery Management</h1>
        <p className="mt-1 text-sm text-slate-700">
          Curate festival photos, approve submissions, assign events, and feature highlights.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="gal-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="gal-form-heading" className="text-lg font-semibold text-slate-900">
          Add Gallery Item
        </h2>
        <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="gal-title" className="text-sm font-medium text-slate-900">
              Title (optional)
            </label>
            <input
              id="gal-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leave blank for no title"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="gal-cat" className="text-sm font-medium text-slate-900">
              Category (optional)
            </label>
            <input
              id="gal-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Crib Competition / Carol Night"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="gal-event" className="text-sm font-medium text-slate-900">
              Linked event (optional)
            </label>
            <select
              id="gal-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2"
            >
              <option value="">General gallery</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="gal-order" className="text-sm font-medium text-slate-900">
              Sort order
            </label>
            <input
              id="gal-order"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="gal-caption" className="text-sm font-medium text-slate-900">
              Caption (optional)
            </label>
            <textarea
              id="gal-caption"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <MediaUploadPicker
              label="Media file"
              value={mediaAssetId}
              assets={assets}
              onChange={setMediaAssetId}
              onAssetUploaded={(asset) => setAssets((prev) => [asset, ...prev])}
              defaultPublic={true}
            />
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <input
              id="gal-featured"
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="gal-featured" className="text-sm font-medium text-slate-900">
              Feature on gallery showcase
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Add to gallery
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Gallery Items (${items.length})`}
        rows={items}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "title",
            header: "Title & File",
            render: (row) => (
              <div>
                <p className="font-semibold text-slate-900">{row.title}</p>
                <p className="text-xs text-slate-600">
                  {row.mediaAsset.originalFilename}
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
                      updateItem(row.id, { moderationStatus: "APPROVED" })
                    }
                    className="min-h-11 rounded bg-emerald-800 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    updateItem(row.id, { isFeatured: !row.isFeatured })
                  }
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100"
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
        title="Delete gallery item?"
        description={`Remove "${deleteTarget?.title ?? ""}" from the gallery?`}
        confirmLabel="Delete item"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
