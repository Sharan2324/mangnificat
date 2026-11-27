"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  type MediaAssetOption,
  ResponsiveTable,
  StatusBanner,
  apiFetch,
} from "@/components/admin/admin-ui";
import { formatIstDateTime } from "@/lib/format/date";

export interface MemberGallerySubmissionRow {
  id: string;
  title: string;
  caption: string | null;
  category: string | null;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  moderatedAt: string | null;
  isFeatured: boolean;
  createdAt: string;
  mediaAsset: { id: string; originalFilename: string; mimeType: string };
  event: { id: string; title: string } | null;
}

export interface MemberMemorySubmissionRow {
  id: string;
  title: string;
  story: string;
  yearOrTag: string | null;
  moderationStatus: "PENDING" | "APPROVED" | "REJECTED";
  moderatedAt: string | null;
  isFeatured: boolean;
  createdAt: string;
  mediaAsset: { id: string; originalFilename: string; mimeType: string } | null;
}

export function MemberSubmissionsClient({
  initialGallery,
  initialMemories,
}: {
  initialGallery: MemberGallerySubmissionRow[];
  initialMemories: MemberMemorySubmissionRow[];
  initialAssets?: MediaAssetOption[];
  events?: Array<{ id: string; title: string }>;
}) {
  const hydrated = useHydrated();
  const [gallery, setGallery] = useState(initialGallery);
  const [memories, setMemories] = useState(initialMemories);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [memTitle, setMemTitle] = useState("");
  const [memStory, setMemStory] = useState("");
  const [memTag, setMemTag] = useState("2026");

  async function reload() {
    const data = await apiFetch<{
      galleryItems: MemberGallerySubmissionRow[];
      memoryItems: MemberMemorySubmissionRow[];
    }>("/api/club/submissions");
    setGallery(data.galleryItems);
    setMemories(data.memoryItems);
  }

  async function submitMemory(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch("/api/club/submissions/memories", {
        method: "POST",
        body: JSON.stringify({
          title: memTitle,
          story: memStory,
          yearOrTag: memTag.trim() || null,
          mediaAssetId: null,
        }),
      });
      setMemTitle("");
      setMemStory("");
      await reload();
      setSuccess("Memory submitted for Admin moderation (status: PENDING).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Memory submission failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">
          Memory Submissions
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Submit festive campus memory stories for public curation. All submissions enter the Admin moderation queue as{" "}
          <strong>PENDING</strong> before appearing publicly. Public gallery photo uploads are restricted to Administrators.
        </p>
      </div>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="club-mem-heading"
        className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 id="club-mem-heading" className="text-lg font-semibold text-slate-900">
          Submit Memory Story
        </h2>
        <form onSubmit={submitMemory} className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sub-mem-title" className="text-sm font-medium text-slate-900">
                Memory headline
              </label>
              <input
                id="sub-mem-title"
                required
                disabled={!hydrated || busy}
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="sub-mem-tag" className="text-sm font-medium text-slate-900">
                Year / Tag
              </label>
              <input
                id="sub-mem-tag"
                value={memTag}
                onChange={(e) => setMemTag(e.target.value)}
                className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sub-mem-story" className="text-sm font-medium text-slate-900">
              Story
            </label>
            <textarea
              id="sub-mem-story"
              required
              minLength={10}
              rows={4}
              disabled={!hydrated || busy}
              value={memStory}
              onChange={(e) => setMemStory(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 px-3 py-2"
            />
          </div>

          <button
            type="submit"
            disabled={!hydrated || busy}
            className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            Submit memory for review
          </button>
        </form>
      </section>

      <ResponsiveTable
        caption={`My Gallery Submissions (${gallery.length})`}
        rows={gallery}
        rowKey={(r) => r.id}
        emptyMessage="No gallery submissions yet."
        columns={[
          {
            key: "title",
            header: "Photo Submission",
            render: (r) => (
              <div>
                <p className="font-semibold text-slate-900">{r.title}</p>
                <p className="text-xs text-slate-600">
                  {r.mediaAsset.originalFilename}
                  {r.event ? ` · ${r.event.title}` : ""}
                </p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Moderation Status",
            render: (r) => `${r.moderationStatus}${r.isFeatured ? " · Featured" : ""}`,
          },
          {
            key: "when",
            header: "Submitted (IST)",
            render: (r) => formatIstDateTime(r.createdAt),
          },
        ]}
      />

      <ResponsiveTable
        caption={`My Memory Submissions (${memories.length})`}
        rows={memories}
        rowKey={(r) => r.id}
        emptyMessage="No memory submissions yet."
        columns={[
          {
            key: "title",
            header: "Memory Story",
            render: (r) => (
              <div>
                <p className="font-semibold text-slate-900">{r.title}</p>
                <p className="text-xs text-slate-600">{r.story.slice(0, 100)}</p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Moderation Status",
            render: (r) => `${r.moderationStatus}${r.isFeatured ? " · Featured" : ""}`,
          },
          {
            key: "when",
            header: "Submitted (IST)",
            render: (r) => formatIstDateTime(r.createdAt),
          },
        ]}
      />
    </div>
  );
}
