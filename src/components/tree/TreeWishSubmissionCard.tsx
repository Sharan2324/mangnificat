"use client";

/**
 * TreeWishSubmissionCard.tsx
 *
 * Phase 4 — Member Wish Composer, Preview, Permanent Confirmation & Draft Persistence
 *
 * - Consumes GET /api/tree-wishes/my and POST /api/tree-wishes.
 * - Persists unpublished drafts locally per user in localStorage across refreshes
 *   and navigation; never exposes drafts to public APIs or other sessions.
 * - Preserves drafts after validation, network, capacity, duplicate, or server errors.
 * - Clears the draft ONLY after server-confirmed HTTP 201 creation.
 * - Shows the member's own moderationStatus (including HIDDEN_BY_MODERATOR) without
 *   exposing moderationReason or moderator identity.
 */

import React, { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  ORNAMENT_TYPES,
  TREE_WISH_DEFAULT_DISPLAY_NAME,
  TREE_WISH_MAX_DISPLAY_NAME_LENGTH,
  TREE_WISH_MAX_MESSAGE_LENGTH,
  createTreeWishSchema,
  type MyTreeWishStatusDto,
  type OrnamentType,
} from "@/lib/validation/tree-wish-schemas";

interface DraftState {
  ornamentType: OrnamentType;
  message: string;
  displayName: string;
}

const DEFAULT_DRAFT: DraftState = {
  ornamentType: "CLASSIC_BAUBLE",
  message: "",
  displayName: "",
};

export function getTreeWishDraftStorageKey(userId: string): string {
  return `magnificat:tree-wish-draft:v1:${userId}`;
}

export function clearTreeWishDraftForUser(userId: string | null | undefined): boolean {
  if (typeof userId !== "string" || userId.trim().length === 0) {
    return false;
  }
  try {
    window.localStorage.removeItem(getTreeWishDraftStorageKey(userId));
    return true;
  } catch {
    return false;
  }
}

function readStoredDraft(userId: string): DraftState | null {
  try {
    const raw = window.localStorage.getItem(getTreeWishDraftStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    return {
      ornamentType:
        parsed.ornamentType && ORNAMENT_TYPES.includes(parsed.ornamentType)
          ? parsed.ornamentType
          : "CLASSIC_BAUBLE",
      message: typeof parsed.message === "string" ? parsed.message : "",
      displayName:
        typeof parsed.displayName === "string" ? parsed.displayName : "",
    };
  } catch {
    return null;
  }
}

export function TreeWishSubmissionCard({
  userId,
  initialStatus,
  onWishCreated,
}: {
  userId: string;
  initialStatus: MyTreeWishStatusDto;
  onWishCreated?: () => void;
}) {
  const messageId = useId();
  const displayNameId = useId();
  const confirmId = useId();
  const router = useRouter();
  const hydrated = useHydrated();

  const [status, setStatus] = useState<MyTreeWishStatusDto>(initialStatus);
  const [userDraft, setUserDraft] = useState<DraftState | null>(null);
  const [confirmedPermanent, setConfirmedPermanent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const draft: DraftState =
    userDraft ?? (hydrated ? readStoredDraft(userId) : null) ?? DEFAULT_DRAFT;

  function setDraft(updater: (prev: DraftState) => DraftState) {
    setUserDraft((prev) => {
      const base =
        prev ?? (hydrated ? readStoredDraft(userId) : null) ?? DEFAULT_DRAFT;
      const next = updater(base);
      try {
        window.localStorage.setItem(
          getTreeWishDraftStorageKey(userId),
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!confirmedPermanent) {
      setErrorMessage(
        "Please confirm that your wish and ornament placement are permanent before submitting."
      );
      return;
    }

    const candidate = {
      ornamentType: draft.ornamentType,
      message: draft.message,
      ...(draft.displayName.trim().length > 0
        ? { displayName: draft.displayName.trim() }
        : {}),
    };

    const validated = createTreeWishSchema.safeParse(candidate);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      setErrorMessage(firstIssue?.message ?? "Please check your wish details.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tree-wishes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-requested-with": "fetch",
        },
        body: JSON.stringify(validated.data),
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: MyTreeWishStatusDto["wish"];
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.ok || !json.data) {
        // Keep draft intact on all failures (validation, capacity, duplicate, rate limit, server error)
        setErrorMessage(
          json?.error?.message ??
            `Unable to place wish (HTTP ${res.status}). Your draft has been preserved.`
        );
        return;
      }

      // Server confirmed creation: clear persisted draft and refresh status
      clearTreeWishDraftForUser(userId);
      setUserDraft(DEFAULT_DRAFT);
      setConfirmedPermanent(false);

      // Re-fetch authoritative /api/tree-wishes/my
      const statusRes = await fetch("/api/tree-wishes/my", {
        headers: { "x-requested-with": "fetch" },
      });
      const statusJson = (await statusRes.json().catch(() => null)) as {
        ok?: boolean;
        data?: MyTreeWishStatusDto;
      } | null;

      if (statusRes.ok && statusJson?.ok && statusJson.data) {
        setStatus(statusJson.data);
      } else {
        setStatus({
          hasWish: true,
          eligibilityStatus: "ALREADY_HAS_WISH",
          wish: {
            ...json.data,
            moderationStatus: "PUBLISHED",
          },
        });
      }

      setSuccessMessage(
        `Your wish has been permanently placed at Slot #${json.data.slotIndex}!`
      );
      router.refresh();
      onWishCreated?.();
    } catch {
      // Network failure: preserve draft intact
      setErrorMessage(
        "Network error while submitting your wish. Your draft is safely preserved—please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (status.eligibilityStatus === "ALREADY_HAS_WISH" && status.wish) {
    const meta = ORNAMENT_METADATA[status.wish.ornamentType];
    const isHidden = status.wish.moderationStatus === "HIDDEN_BY_MODERATOR";

    return (
      <section
        aria-label="Your Christmas Tree Wish"
        data-testid="my-wish-status-card"
        className="rounded-2xl border border-[#d6b477]/50 bg-[#2a0d19] p-6 text-[#fdf8ee] shadow-lg"
      >
        {successMessage && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-emerald-400/50 bg-emerald-950/70 p-3 text-sm text-emerald-100"
          >
            {successMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#e8cea0]">
              Permanent Placement • Slot #{status.wish.slotIndex} of 150
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">
              Your Ornament on the Magnificat Tree
            </h2>
          </div>

          <span
            data-testid="my-wish-moderation-badge"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isHidden
                ? "border border-amber-400/50 bg-amber-950/80 text-amber-200"
                : "border border-emerald-400/50 bg-emerald-950/80 text-emerald-200"
            }`}
          >
            {isHidden ? "Hidden by Moderator" : "Published on Tree"}
          </span>
        </div>

        {isHidden && (
          <div
            role="status"
            data-testid="my-wish-hidden-notice"
            className="mt-4 rounded-xl border border-amber-400/40 bg-amber-950/50 p-4 text-sm text-amber-100"
          >
            Your wish is currently hidden from public view by an administrator.
            Your permanent ornament slot (#{status.wish.slotIndex}) remains
            reserved.
          </div>
        )}

        <div className="mt-4 rounded-xl border border-[#d6b477]/35 bg-[#1a070f] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#e8cea0]">
            <span aria-hidden="true">{meta.symbol}</span>
            <span>{meta.label}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-[#fdf8ee]">
            {status.wish.message}
          </p>
          <p className="mt-2 text-xs text-[#fdf8ee]/75">
            Displayed as:{" "}
            {status.wish.displayName ?? TREE_WISH_DEFAULT_DISPLAY_NAME}
          </p>
        </div>
      </section>
    );
  }

  if (status.eligibilityStatus === "CAPACITY_FULL") {
    return (
      <section
        aria-label="Christmas Tree Capacity Full"
        className="rounded-2xl border border-[#d6b477]/45 bg-[#2a0d19] p-6 text-[#fdf8ee]"
      >
        <h2 className="text-xl font-bold text-[#e8cea0]">
          All 150 Ornament Slots Are Filled
        </h2>
        <p className="mt-2 text-sm text-[#fdf8ee]/85">
          Every permanent slot on the Magnificat 2026 Christmas Tree has been
          claimed. You can still explore published wishes below.
        </p>
      </section>
    );
  }

  if (status.eligibilityStatus === "NOT_ELIGIBLE") {
    return (
      <section
        aria-label="Wish Submission Ineligible"
        className="rounded-2xl border border-red-300/40 bg-[#2a0d19] p-6 text-[#fdf8ee]"
      >
        <h2 className="text-xl font-bold text-red-200">
          Not Eligible to Place a Wish
        </h2>
        <p className="mt-2 text-sm text-[#fdf8ee]/85">
          Active organizing-club membership or administrator access is required
          to place a wish on the tree.
        </p>
      </section>
    );
  }

  const selectedMeta = ORNAMENT_METADATA[draft.ornamentType];
  const previewDisplayName =
    draft.displayName.trim() || TREE_WISH_DEFAULT_DISPLAY_NAME;

  return (
    <section
      aria-label="Place Your Christmas Tree Wish"
      data-testid="wish-composer-card"
      className="rounded-2xl border border-[#d6b477]/50 bg-[#2a0d19] p-6 text-[#fdf8ee] shadow-lg"
    >
      <h2 className="text-xl font-bold text-[#e8cea0]">
        Place Your Ornament on the Magnificat Tree
      </h2>
      <p className="mt-1 text-sm text-[#fdf8ee]/80">
        Each eligible member may place one permanent wish. Choose an ornament,
        write your message, and preview before confirming.
      </p>

      {errorMessage && (
        <div
          role="alert"
          data-testid="wish-composer-error"
          className="mt-4 rounded-xl border border-red-400/60 bg-red-950/70 p-3 text-sm text-red-100"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-6" noValidate>
        {/* 1. Ornament Selector */}
        <fieldset>
          <legend className="text-sm font-semibold text-[#e8cea0]">
            1. Choose an Ornament (14 designs)
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {ORNAMENT_TYPES.map((type) => {
              const meta = ORNAMENT_METADATA[type];
              const checked = draft.ornamentType === type;
              return (
                <label
                  key={type}
                  className={`flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl border p-2 text-center text-xs transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#fef08a] ${
                    checked
                      ? "border-[#fef08a] bg-[#54182f] text-white ring-1 ring-[#fef08a]"
                      : "border-[#d6b477]/30 bg-[#1a070f] text-[#fdf8ee]/85 hover:border-[#d6b477]/70"
                  }`}
                >
                  <input
                    type="radio"
                    name="ornamentType"
                    value={type}
                    checked={checked}
                    onChange={() =>
                      setDraft((prev) => ({ ...prev, ornamentType: type }))
                    }
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mb-1 flex h-6 w-6 items-center justify-center rounded-full text-sm"
                    style={{
                      backgroundColor: meta.colorHex,
                      color: meta.accentHex,
                    }}
                  >
                    {meta.symbol}
                  </span>
                  <span className="font-medium leading-tight">
                    {meta.shortLabel}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* 2. Wish Message */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={messageId}
              className="text-sm font-semibold text-[#e8cea0]"
            >
              2. Your Wish Message *
            </label>
            <span
              data-testid="wish-message-counter"
              className="text-xs text-[#fdf8ee]/75"
            >
              {draft.message.length} / {TREE_WISH_MAX_MESSAGE_LENGTH}
            </span>
          </div>
          <textarea
            id={messageId}
            rows={4}
            maxLength={TREE_WISH_MAX_MESSAGE_LENGTH}
            value={draft.message}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, message: e.target.value }))
            }
            placeholder="Write a warm Christmas wish for the Magnificat community…"
            className="mt-2 w-full rounded-xl border border-[#d6b477]/40 bg-[#1a070f] p-3 text-sm text-white placeholder:text-[#fdf8ee]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
          />
        </div>

        {/* 3. Optional Display Name */}
        <div>
          <label
            htmlFor={displayNameId}
            className="text-sm font-semibold text-[#e8cea0]"
          >
            3. Display Name (optional)
          </label>
          <input
            id={displayNameId}
            type="text"
            maxLength={TREE_WISH_MAX_DISPLAY_NAME_LENGTH}
            value={draft.displayName}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, displayName: e.target.value }))
            }
            placeholder={TREE_WISH_DEFAULT_DISPLAY_NAME}
            className="mt-2 w-full rounded-xl border border-[#d6b477]/40 bg-[#1a070f] p-3 text-sm text-white placeholder:text-[#fdf8ee]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
          />
          <p className="mt-1 text-xs text-[#fdf8ee]/70">
            Leave blank to appear as &ldquo;{TREE_WISH_DEFAULT_DISPLAY_NAME}&rdquo;.
          </p>
        </div>

        {/* 4. Live Preview */}
        <div
          aria-label="Wish preview"
          data-testid="wish-live-preview"
          className="rounded-xl border border-[#d6b477]/35 bg-[#1a070f] p-4"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[#e8cea0]">
            Ornament Preview
          </p>
          <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-white">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-full text-xs"
              style={{
                backgroundColor: selectedMeta.colorHex,
                color: selectedMeta.accentHex,
              }}
            >
              {selectedMeta.symbol}
            </span>
            <span>{selectedMeta.label}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap text-sm text-[#fdf8ee]/90">
            {draft.message.trim() || "Your wish message will appear here…"}
          </p>
          <p className="mt-2 text-xs text-[#fdf8ee]/70">
            — {previewDisplayName}
          </p>
        </div>

        {/* 5. Permanent Confirmation */}
        <div className="rounded-xl border border-[#d6b477]/40 bg-[#1a070f] p-4">
          <label
            htmlFor={confirmId}
            className="flex cursor-pointer items-start gap-3 text-sm text-[#fdf8ee]"
          >
            <input
              id={confirmId}
              type="checkbox"
              checked={confirmedPermanent}
              onChange={(e) => setConfirmedPermanent(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#d6b477]"
            />
            <span>
              I understand that my ornament and wish are{" "}
              <strong>permanent</strong> on the Magnificat 2026 tree and cannot
              be edited or deleted after submission.
            </span>
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 rounded-xl bg-[#d6b477] px-5 py-2.5 text-sm font-bold text-[#2a0d19] transition-colors hover:bg-[#e8cea0] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
        >
          {submitting ? "Placing Ornament…" : "Place Permanent Wish"}
        </button>
      </form>
    </section>
  );
}
