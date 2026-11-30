"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Flag, Heart, ShieldAlert, X } from "lucide-react";
import { StatusBanner, apiFetch } from "@/components/admin/admin-ui";
import type { MemberCommunityPostDto } from "@/server/services/community-board.service";
import { formatIstDateTime } from "@/lib/format/date";
import { useHydrated } from "@/lib/hooks/use-hydrated";

export function CommunityBoardClient({
  initialPosts,
  currentUserName,
  isAdmin,
}: {
  initialPosts: MemberCommunityPostDto[];
  currentUserName: string;
  isAdmin: boolean;
}) {
  const hydrated = useHydrated();
  const [posts, setPosts] = useState<MemberCommunityPostDto[]>(initialPosts);
  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [body, setBody] = useState("");
  const [busyPostSubmit, setBusyPostSubmit] = useState(false);
  const [likingPostId, setLikingPostId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Report modal dialog state
  const [reportTarget, setReportTarget] = useState<MemberCommunityPostDto | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportingBusy, setReportingBusy] = useState(false);

  const reportDialogRef = useRef<HTMLDialogElement>(null);
  const pressedBackdropRef = useRef(false);
  const reportTitleId = useId();
  const reportHintId = useId();
  const reportReasonId = useId();
  const bodyHintId = useId();

  useEffect(() => {
    const dialog = reportDialogRef.current;
    if (!dialog) return;
    if (reportTarget && !dialog.open) {
      dialog.showModal();
    } else if (!reportTarget && dialog.open) {
      dialog.close();
    }
  }, [reportTarget]);

  function closeReportModal() {
    if (reportingBusy) return;
    if (reportDialogRef.current) {
      reportDialogRef.current.returnValue = "";
    }
    setReportTarget(null);
    setReportReason("");
    setReportError(null);
  }

  function isPointerOutsideDialog(
    e: React.PointerEvent<HTMLDialogElement>,
    dialog: HTMLDialogElement
  ) {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusyPostSubmit(true);

    try {
      const data = await apiFetch<{ post: MemberCommunityPostDto }>(
        "/api/community/posts",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim() || null,
            tag: tag.trim() || null,
            body,
          }),
        }
      );
      setPosts((prev) => [data.post, ...prev]);
      setTitle("");
      setTag("");
      setBody("");
      setSuccess("Your community post has been published for club members.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to publish community post"
      );
    } finally {
      setBusyPostSubmit(false);
    }
  }

  async function handleToggleLike(postId: string) {
    setError(null);
    setLikingPostId(postId);
    try {
      const data = await apiFetch<{
        postId: string;
        likedByMe: boolean;
        likeCount: number;
      }>(`/api/community/posts/${postId}/like`, {
        method: "POST",
      });

      setPosts((prev) =>
        prev.map((post) =>
          post.id === data.postId
            ? {
                ...post,
                likedByMe: data.likedByMe,
                likeCount: data.likeCount,
              }
            : post
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update like status"
      );
    } finally {
      setLikingPostId(null);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTarget) return;
    setReportError(null);
    setReportingBusy(true);

    try {
      const data = await apiFetch<{
        report: { id: string; postId: string; status: "PENDING" | "DISMISSED" };
      }>(`/api/community/posts/${reportTarget.id}/report`, {
        method: "POST",
        body: JSON.stringify({ reason: reportReason }),
      });

      setPosts((prev) =>
        prev.map((post) =>
          post.id === data.report.postId
            ? {
                ...post,
                reportedByMe: true,
                myReportStatus: data.report.status,
              }
            : post
        )
      );
      setReportTarget(null);
      setReportReason("");
      setReportError(null);
      setSuccess(
        "Thank you. Your report has been sent to the administrators for moderation review."
      );
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : "Failed to submit report"
      );
    } finally {
      setReportingBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="storybook-paper rounded-2xl border-2 border-[#C89D54] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="storybook-sans inline-flex rounded-full border border-[#54182F] bg-[#FFF0EE] px-3 py-1 text-xs font-bold tracking-wider text-[#54182F] uppercase">
              Magnificat 2026 · Club Members Only
            </p>
            <h1 className="storybook-heading text-3xl font-bold text-[#54182F]">
              Club Community Board
            </h1>
            <p className="storybook-sans storybook-prose text-sm text-[#292524]">
              Welcome, <strong>{currentUserName}</strong>. Share rehearsal reflections, festival updates, and encouragement privately with authorized organizing club members and administrators.
            </p>
          </div>

          <div className="storybook-sans flex flex-wrap gap-2">
            <Link
              href="/gallery"
              className="inline-flex min-h-11 items-center rounded-md border-2 border-[#54182F] bg-white px-4 py-2 text-sm font-semibold text-[#54182F] hover:bg-[#F7ECDC]"
            >
              Open Club Gallery
            </Link>
            {isAdmin && (
              <Link
                href="/admin/community"
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#54182F] px-4 py-2 text-sm font-semibold text-[#FDF8EE] hover:bg-[#3B0F20]"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>Admin Moderation</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      <StatusBanner error={error} success={success} />

      <section
        aria-labelledby="compose-post-heading"
        className="rounded-2xl border border-[#D6C5A7] bg-white p-6 shadow-sm"
      >
        <h2
          id="compose-post-heading"
          className="storybook-heading text-xl font-bold text-[#7F1D1D]"
        >
          Share a Community Post
        </h2>

        <form
          onSubmit={handleCreatePost}
          aria-labelledby="compose-post-heading"
          className="storybook-sans mt-4 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="community-post-title"
                className="text-sm font-medium text-slate-900"
              >
                Headline (optional)
              </label>
              <input
                id="community-post-title"
                name="title"
                type="text"
                maxLength={160}
                disabled={!hydrated || busyPostSubmit}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Acoustic rehearsal highlight"
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="community-post-tag"
                className="text-sm font-medium text-slate-900"
              >
                Topic tag (optional)
              </label>
              <input
                id="community-post-tag"
                name="tag"
                type="text"
                maxLength={60}
                disabled={!hydrated || busyPostSubmit}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Choir / Logistics / Appreciation"
                className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="community-post-body"
              className="text-sm font-medium text-slate-900"
            >
              Message <span aria-hidden="true">*</span>
            </label>
            <p id={bodyHintId} className="mt-0.5 text-xs text-slate-600">
              3 to 3,000 characters. Visible only to organizing club members and administrators.
            </p>
            <textarea
              id="community-post-body"
              name="body"
              required
              minLength={3}
              maxLength={3000}
              rows={4}
              aria-describedby={bodyHintId}
              disabled={!hydrated || busyPostSubmit}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={!hydrated || busyPostSubmit}
            className="inline-flex min-h-11 items-center rounded-md bg-[#54182F] px-5 py-2.5 text-sm font-semibold text-[#FDF8EE] hover:bg-[#3B0F20] disabled:opacity-60"
          >
            {busyPostSubmit ? "Publishing..." : "Publish Community Post"}
          </button>
        </form>
      </section>

      <section aria-labelledby="community-feed-heading" className="space-y-4">
        <h2
          id="community-feed-heading"
          className="storybook-heading text-2xl font-bold text-[#14532D]"
        >
          Member Feed ({posts.length})
        </h2>

        {posts.length === 0 ? (
          <p className="storybook-sans rounded-xl border border-[#D6C5A7] bg-white p-6 text-sm text-[#44403C]">
            No community posts have been shared yet. Start the conversation above!
          </p>
        ) : (
          <ul className="space-y-4">
            {posts.map((post) => {
              const postContext = post.title || `post by ${post.author.name}`;
              return (
                <li key={post.id}>
                  <article className="rounded-2xl border border-[#D6C5A7] bg-white p-5 shadow-sm">
                    <div className="storybook-sans flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#54182F]">
                          {post.author.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <time dateTime={post.createdAt}>
                          {formatIstDateTime(post.createdAt)}
                        </time>
                      </div>
                      {post.tag && (
                        <span className="rounded-full border border-[#D6B477] bg-[#FDF8EE] px-2.5 py-0.5 font-semibold text-[#54182F]">
                          {post.tag}
                        </span>
                      )}
                    </div>

                    <h3 className="storybook-heading mt-2 text-lg font-bold text-[#1E1B18]">
                      {post.title ?? "Club Note"}
                    </h3>

                    <p className="storybook-sans storybook-prose mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#292524]">
                      {post.body}
                    </p>

                    <div className="storybook-sans mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7DEC8] pt-3">
                      <button
                        type="button"
                        aria-pressed={post.likedByMe}
                        disabled={!hydrated || likingPostId === post.id}
                        onClick={() => void handleToggleLike(post.id)}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                          post.likedByMe
                            ? "border-[#9B1C1C] bg-[#9B1C1C] text-white hover:bg-[#7F1D1D]"
                            : "border-[#D6C5A7] bg-[#FFFDF7] text-[#54182F] hover:bg-[#F7ECDC]"
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${post.likedByMe ? "fill-current" : ""}`}
                          aria-hidden="true"
                        />
                        <span>{post.likedByMe ? "Liked" : "Like"}</span>
                        <span className="rounded-full bg-black/10 px-2 py-0.5 tabular-nums">
                          {post.likeCount}
                        </span>
                        <span className="visually-hidden">
                          {" "}
                          — {postContext}
                        </span>
                      </button>

                      {post.reportedByMe ? (
                        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {post.myReportStatus === "DISMISSED"
                              ? "Report reviewed"
                              : "Reported for review"}
                          </span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!hydrated}
                          onClick={() => {
                            setReportError(null);
                            setReportReason("");
                            setReportTarget(post);
                          }}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-900 hover:bg-red-50 disabled:opacity-60"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Report</span>
                          <span className="visually-hidden">
                            {" "}
                            — {postContext}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <dialog
        ref={reportDialogRef}
        aria-labelledby={reportTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        onPointerDown={(e) => {
          const el = reportDialogRef.current;
          pressedBackdropRef.current = Boolean(
            el && isPointerOutsideDialog(e, el)
          );
        }}
        onPointerUp={(e) => {
          const el = reportDialogRef.current;
          if (
            el &&
            pressedBackdropRef.current &&
            isPointerOutsideDialog(e, el)
          ) {
            closeReportModal();
          }
          pressedBackdropRef.current = false;
        }}
        onClose={closeReportModal}
        onCancel={(e) => {
          e.preventDefault();
          closeReportModal();
        }}
        className="w-full rounded-2xl border border-slate-300 bg-white p-6 text-slate-900 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={reportTitleId} className="text-lg font-bold text-slate-900">
            Report inappropriate post
          </h2>
          <button
            type="button"
            aria-label="Close report dialog"
            disabled={reportingBusy}
            onClick={closeReportModal}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-900 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-700">
          Administrators will review{" "}
          <strong>
            {reportTarget?.title || `post by ${reportTarget?.author.name ?? "member"}`}
          </strong>{" "}
          and remove inappropriate content if necessary.
        </p>

        {reportError && (
          <div
            role="alert"
            aria-live="assertive"
            className="mt-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-950"
          >
            {reportError}
          </div>
        )}

        <form onSubmit={handleSubmitReport} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor={reportReasonId}
              className="text-sm font-medium text-slate-900"
            >
              Reason for report <span aria-hidden="true">*</span>
            </label>
            <p id={reportHintId} className="mt-0.5 text-xs text-slate-600">
              Provide 5 to 1,000 characters explaining why this post should be reviewed.
            </p>
            <textarea
              id={reportReasonId}
              name="reason"
              required
              autoFocus
              minLength={5}
              maxLength={1000}
              rows={3}
              aria-describedby={reportHintId}
              disabled={reportingBusy}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="form-control mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={reportingBusy}
              onClick={closeReportModal}
              className="inline-flex min-h-11 items-center rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reportingBusy}
              className="inline-flex min-h-11 items-center rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {reportingBusy ? "Submitting..." : "Submit Report"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
