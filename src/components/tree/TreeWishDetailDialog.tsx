"use client";

/**
 * TreeWishDetailDialog.tsx
 *
 * Stage 5B-2 Milestone 1 — Shared Accessible Wish Detail Dialog
 *
 * Extracted from TreeFallback2D so 3D ornaments, 2D ornaments, and the
 * semantic list view share the exact same accessible native <dialog>
 * experience (focus move on open, Escape/backdrop close, focus restoration).
 */

import React, { useEffect, useRef } from "react";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import type { PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";

export interface TreeWishDetailDialogProps {
  wish: PublicTreeWishDto | null;
  onClose: () => void;
  restoreFocusToRef?: React.RefObject<HTMLElement | null>;
}

export function TreeWishDetailDialog({
  wish,
  onClose,
  restoreFocusToRef,
}: TreeWishDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (wish) {
      if (!dialog.open) {
        dialog.showModal();
      }
      closeButtonRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
      restoreFocusToRef?.current?.focus();
    }
  }, [wish, restoreFocusToRef]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tree-wish-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-[#d6b477]/60 bg-[#2a0d19] p-6 text-[#fdf8ee] shadow-2xl backdrop:bg-black/70"
    >
      {wish && (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#e8cea0]">
                Slot #{wish.slotIndex} •{" "}
                {ORNAMENT_METADATA[wish.ornamentType].label}
              </p>
              <h3
                id="tree-wish-dialog-title"
                className="mt-1 text-lg font-bold text-white"
              >
                Wish by {wish.displayName ?? "Anonymous CMS Member"}
              </h3>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#d6b477]/50 px-3 py-1 text-xs font-semibold text-[#fdf8ee] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
            >
              Close
            </button>
          </div>
          <p className="mt-4 whitespace-pre-wrap rounded-xl border border-[#d6b477]/30 bg-[#1a070f] p-4 text-sm leading-relaxed text-[#fdf8ee]">
            {wish.message}
          </p>
        </div>
      )}
    </dialog>
  );
}
