"use client";

import { useState } from "react";
import {
  ConfirmDialog,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "./admin-ui";

export interface ContentBlockRow {
  id: string;
  key: string;
  section: string;
  title: string;
  subtitle: string | null;
  body: string | null;
  dataJson: unknown;
  sortOrder: number;
  isPublished: boolean;
  updatedAt: string;
}

export function ContentBlocksManager({
  initialBlocks,
}: {
  initialBlocks: ContentBlockRow[];
}) {
  const [blocks, setBlocks] = useState(initialBlocks);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentBlockRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [key, setKey] = useState("");
  const [section, setSection] = useState("hero");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [body, setBody] = useState("");
  const [dataJsonText, setDataJsonText] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isPublished, setIsPublished] = useState(false);

  async function reload() {
    const data = await apiFetch<{ blocks: ContentBlockRow[] }>(
      "/api/admin/content"
    );
    setBlocks(data.blocks);
  }

  function resetForm() {
    setEditingId(null);
    setKey("");
    setSection("hero");
    setTitle("");
    setSubtitle("");
    setBody("");
    setDataJsonText("");
    setSortOrder("0");
    setIsPublished(false);
  }

  function startEdit(block: ContentBlockRow) {
    setEditingId(block.id);
    setKey(block.key);
    setSection(block.section);
    setTitle(block.title);
    setSubtitle(block.subtitle ?? "");
    setBody(block.body ?? "");
    setDataJsonText(
      block.dataJson ? JSON.stringify(block.dataJson, null, 2) : ""
    );
    setSortOrder(String(block.sortOrder));
    setIsPublished(block.isPublished);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);

    let parsedJson: Record<string, unknown> | null = null;
    if (dataJsonText.trim()) {
      try {
        const parsed = JSON.parse(dataJsonText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Structured JSON must be a JSON object");
        }
        parsedJson = parsed as Record<string, unknown>;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Invalid JSON payload"
        );
        setBusy(false);
        return;
      }
    }

    try {
      if (editingId) {
        await apiFetch(`/api/admin/content/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify({
            section,
            title,
            subtitle: subtitle.trim() || null,
            body: body.trim() || null,
            dataJson: parsedJson,
            sortOrder: Number(sortOrder),
            isPublished,
          }),
        });
        setSuccess(`Updated content block "${key}".`);
      } else {
        await apiFetch("/api/admin/content", {
          method: "POST",
          body: JSON.stringify({
            key,
            section,
            title,
            subtitle: subtitle.trim() || null,
            body: body.trim() || null,
            dataJson: parsedJson,
            sortOrder: Number(sortOrder),
            isPublished,
          }),
        });
        setSuccess(`Created content block "${key}".`);
      }
      resetForm();
      await reload();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save content block"
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/content/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await reload();
      setSuccess("Content block deleted.");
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
          Public Website Content Management
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Manage structured public storybook sections, copy blocks, and published flags stored centrally for the public portal.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="cms-form-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <h2 id="cms-form-heading" className="text-lg font-semibold text-slate-900">
            {editingId ? `Edit Block: ${key}` : "Create Content Block"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-11 rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-900"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="cms-key" className="text-sm font-medium text-slate-900">
              Unique key
            </label>
            <input
              id="cms-key"
              required
              disabled={Boolean(editingId)}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="landing.hero"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label htmlFor="cms-section" className="text-sm font-medium text-slate-900">
              Section
            </label>
            <input
              id="cms-section"
              required
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder="hero / schedule / about"
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="cms-order" className="text-sm font-medium text-slate-900">
              Sort order
            </label>
            <input
              id="cms-order"
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="cms-title" className="text-sm font-medium text-slate-900">
              Title
            </label>
            <input
              id="cms-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="cms-subtitle" className="text-sm font-medium text-slate-900">
              Subtitle (optional)
            </label>
            <input
              id="cms-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="cms-body" className="text-sm font-medium text-slate-900">
              Body copy (optional)
            </label>
            <textarea
              id="cms-body"
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="cms-json" className="text-sm font-medium text-slate-900">
              Structured JSON metadata (optional object)
            </label>
            <textarea
              id="cms-json"
              rows={3}
              value={dataJsonText}
              onChange={(e) => setDataJsonText(e.target.value)}
              placeholder='{"ctaLabel": "Explore Events"}'
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-3 md:col-span-3">
            <input
              id="cms-published"
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-5 w-5"
            />
            <label htmlFor="cms-published" className="text-sm font-medium text-slate-900">
              Published on public site
            </label>
          </div>
          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {editingId ? "Update block" : "Create block"}
            </button>
          </div>
        </form>
      </section>

      <ResponsiveTable
        caption={`Public Content Blocks (${blocks.length})`}
        rows={blocks}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "key",
            header: "Key & Section",
            render: (row) => (
              <div>
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-900">
                  {row.key}
                </code>
                <p className="text-xs text-slate-600">{row.section}</p>
              </div>
            ),
          },
          {
            key: "title",
            header: "Title",
            render: (row) => row.title,
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (row.isPublished ? "PUBLISHED" : "DRAFT"),
          },
          {
            key: "actions",
            header: "Actions",
            render: (row) => (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startEdit(row)}
                  className="min-h-11 rounded border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-900"
                >
                  Edit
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
        title="Delete content block?"
        description={`Remove block "${deleteTarget?.key ?? ""}"?`}
        confirmLabel="Delete block"
        destructive={true}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
