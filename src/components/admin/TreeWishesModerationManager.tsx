"use client";

/**
 * TreeWishesModerationManager.tsx
 *
 * Phase 4 — Admin Moderation UI for Christmas Tree Wishes
 *
 * - Consumes PATCH /api/admin/tree-wishes/[id].
 * - Server responses are authoritative: UI state updates ONLY after HTTP 200 OK.
 * - On failure: preserves current moderationStatus, shows no success message,
 *   displays accessible error alert, preserves reason draft, and allows retry.
 * - Prevents duplicate requests while a moderation action is pending.
 * - Preserves permanent slotIndex across hide and republish operations.
 */

import React, { useMemo, useState } from "react";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import { formatIstDateTime } from "@/lib/format/date";
import type { TreeWishModerationStatus } from "@/lib/validation/tree-wish-schemas";
import type { AdminTreeWishDto } from "@/server/services/tree-wish.service";

type FilterMode = "ALL" | "PUBLISHED" | "HIDDEN_BY_MODERATOR";

export function TreeWishesModerationManager({
  initialWishes,
}: {
  initialWishes: AdminTreeWishDto[];
}) {
  const [wishes, setWishes] = useState<AdminTreeWishDto[]>(initialWishes);
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [search, setSearch] = useState("");
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [pendingWishId, setPendingWishId] = useState<string | null>(null);
  const [errorByWishId, setErrorByWishId] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const counts = useMemo(() => {
    let published = 0;
    let hidden = 0;
    for (const w of wishes) {
      if (w.moderationStatus === "PUBLISHED") published += 1;
      else hidden += 1;
    }
    return { total: wishes.length, published, hidden };
  }, [wishes]);

  const filteredWishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wishes.filter((w) => {
      if (filter !== "ALL" && w.moderationStatus !== filter) return false;
      if (!q) return true;
      return (
        w.message.toLowerCase().includes(q) ||
        (w.displayName ?? "").toLowerCase().includes(q) ||
        w.author.name.toLowerCase().includes(q) ||
        w.author.email.toLowerCase().includes(q) ||
        String(w.slotIndex) === q
      );
    });
  }, [filter, search, wishes]);

  async function handleModerate(
    wish: AdminTreeWishDto,
    targetStatus: TreeWishModerationStatus
  ) {
    // Prevent duplicate concurrent requests
    if (pendingWishId !== null) return;

    setPendingWishId(wish.id);
    setStatusMessage(null);
    setErrorByWishId((prev) => {
      const next = { ...prev };
      delete next[wish.id];
      return next;
    });

    const reasonText = (reasonDrafts[wish.id] ?? "").trim();

    try {
      const res = await fetch(`/api/admin/tree-wishes/${wish.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-requested-with": "fetch",
        },
        body: JSON.stringify({
          moderationStatus: targetStatus,
          ...(reasonText.length > 0 ? { moderationReason: reasonText } : {}),
        }),
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: AdminTreeWishDto;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.ok || !json.data) {
        setErrorByWishId((prev) => ({
          ...prev,
          [wish.id]:
            json?.error?.message ??
            `Moderation update failed (HTTP ${res.status}). State was not changed.`,
        }));
        return;
      }

      const updatedWish = json.data;
      setWishes((prev) =>
        prev.map((item) => (item.id === updatedWish.id ? updatedWish : item))
      );
      setReasonDrafts((prev) => {
        const next = { ...prev };
        delete next[wish.id];
        return next;
      });
      setStatusMessage(
        `Slot #${updatedWish.slotIndex} is now ${
          updatedWish.moderationStatus === "HIDDEN_BY_MODERATOR"
            ? "hidden from public view"
            : "published on the tree"
        }.`
      );
    } catch {
      setErrorByWishId((prev) => ({
        ...prev,
        [wish.id]:
          "Network error while updating wish moderation. State was not changed — you may retry.",
      }));
    } finally {
      setPendingWishId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Christmas Tree Wishes Moderation
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review submitted wishes and hide or republish ornaments. Hiding a
            wish removes it from public view while keeping its permanent slot
            reserved.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
            Total: {counts.total} / 150
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-900">
            Published: {counts.published}
          </span>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
            Hidden: {counts.hidden}
          </span>
        </div>
      </header>

      {statusMessage && (
        <div
          role="status"
          data-testid="admin-tree-moderation-success"
          className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-950"
        >
          {statusMessage}
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter wishes" className="flex flex-wrap gap-2">
          {(
            [
              { key: "ALL", label: `All (${counts.total})` },
              { key: "PUBLISHED", label: `Published (${counts.published})` },
              { key: "HIDDEN_BY_MODERATOR", label: `Hidden (${counts.hidden})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              aria-pressed={filter === tab.key}
              className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <span className="sr-only">Search wishes</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search message, author, or slot #…"
            className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 sm:w-64"
          />
        </label>
      </div>

      {filteredWishes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          No tree wishes match the current filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {filteredWishes.map((wish) => {
            const meta = ORNAMENT_METADATA[wish.ornamentType];
            const isHidden = wish.moderationStatus === "HIDDEN_BY_MODERATOR";
            const isPending = pendingWishId === wish.id;
            const wishError = errorByWishId[wish.id];

            return (
              <li
                key={wish.id}
                data-testid={`admin-tree-wish-${wish.id}`}
                data-slot-index={wish.slotIndex}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                        Slot #{wish.slotIndex}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {meta.symbol} {meta.label}
                      </span>
                      <span
                        data-testid={`wish-status-badge-${wish.id}`}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isHidden
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-900"
                        }`}
                      >
                        {isHidden ? "HIDDEN_BY_MODERATOR" : "PUBLISHED"}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-600">
                      Author: <strong>{wish.author.name}</strong> ({wish.author.email})
                      {" • "}Display name:{" "}
                      <strong>{wish.displayName ?? "Anonymous CMS Member"}</strong>
                    </p>
                  </div>

                  <p className="text-xs text-slate-500">
                    Submitted {formatIstDateTime(wish.createdAt)}
                  </p>
                </div>

                <p className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900">
                  {wish.message}
                </p>

                {wish.moderationReason && (
                  <p className="mt-2 text-xs text-slate-600">
                    Last moderation note: {wish.moderationReason}
                  </p>
                )}

                {wishError && (
                  <div
                    role="alert"
                    data-testid={`wish-moderation-error-${wish.id}`}
                    className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900"
                  >
                    {wishError}
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    maxLength={500}
                    value={reasonDrafts[wish.id] ?? ""}
                    disabled={pendingWishId !== null}
                    onChange={(e) =>
                      setReasonDrafts((prev) => ({
                        ...prev,
                        [wish.id]: e.target.value,
                      }))
                    }
                    placeholder="Optional moderation reason (internal only)…"
                    aria-label={`Moderation reason for slot ${wish.slotIndex}`}
                    className="min-h-10 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 disabled:bg-slate-100"
                  />

                  {isHidden ? (
                    <button
                      type="button"
                      disabled={pendingWishId !== null}
                      onClick={() => handleModerate(wish, "PUBLISHED")}
                      className="min-h-10 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isPending ? "Saving…" : "Republish"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pendingWishId !== null}
                      onClick={() => handleModerate(wish, "HIDDEN_BY_MODERATOR")}
                      className="min-h-10 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isPending ? "Saving…" : "Hide from Tree"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
