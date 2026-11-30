"use client";

/**
 * TreeFallback2D.tsx
 *
 * Phase 4 — Accessible 2D Christmas Tree Fallback & Semantic Directory
 *
 * - Reuses the exact deterministic 150-slot layout from TREE_SLOTS (no regeneration,
 *   no reordering, no compaction).
 * - Zero dependency on WebGL or Three.js.
 * - Renders only PUBLISHED wishes; hidden or unclaimed slots remain permanently
 *   reserved in the 150-slot layout without leaking hidden wish data.
 * - Provides keyboard arrow/Tab navigation, focus management with <dialog>,
 *   visible focus rings, and a semantic HTML list alternative.
 */

import React, { useId, useMemo, useRef, useState } from "react";
import { TreeWishDetailDialog } from "@/components/tree/TreeWishDetailDialog";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import { TREE_SLOTS, type TreeSlot } from "@/lib/festival/tree-slots";
import {
  TREE_WISH_MAX_CAPACITY,
  type PublicTreeWishDto,
} from "@/lib/validation/tree-wish-schemas";

export interface TreeFallback2DProps {
  wishes: PublicTreeWishDto[];
  highlightWishId?: string | null;
  heading?: string;
  showHeader?: boolean;
  transparentStage?: boolean;
  onSelectWish?: (
    wish: PublicTreeWishDto,
    triggerEl: HTMLButtonElement | null
  ) => void;
}

export interface ProjectedSlot2D {
  slot: TreeSlot;
  leftPercent: number;
  topPercent: number;
  wish: PublicTreeWishDto | null;
}

/**
 * Projects the deterministic 3D world-space TREE_SLOTS into 2D percentage coordinates
 * while preserving exact slotIndex assignments and never compacting gaps.
 */
export function projectSlotsTo2D(wishes: PublicTreeWishDto[]): ProjectedSlot2D[] {
  const wishBySlot = new Map<number, PublicTreeWishDto>();
  for (const wish of wishes) {
    wishBySlot.set(wish.slotIndex, wish);
  }

  return TREE_SLOTS.map((slot) => {
    // nx is in [-1, 1], ny is in [0, 1]
    const leftPercent = Number((50 + slot.nx * 38).toFixed(2));
    const topPercent = Number((92 - slot.ny * 80).toFixed(2));
    return {
      slot,
      leftPercent,
      topPercent,
      wish: wishBySlot.get(slot.slotIndex) ?? null,
    };
  });
}

export function TreeFallback2D({
  wishes,
  highlightWishId = null,
  heading = "Magnificat 2026 Wish Tree (2D Accessible View)",
  showHeader = true,
  transparentStage = false,
  onSelectWish,
}: TreeFallback2DProps) {
  const headingId = useId();
  const [viewMode, setViewMode] = useState<"tree" | "list">("tree");
  const [selectedWish, setSelectedWish] = useState<PublicTreeWishDto | null>(null);
  const triggerButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const projectedSlots = useMemo(() => projectSlotsTo2D(wishes), [wishes]);
  const publishedSlots = useMemo(
    () => projectedSlots.filter((item): item is ProjectedSlot2D & { wish: PublicTreeWishDto } => item.wish !== null),
    [projectedSlots]
  );

  function openWishDetail(wish: PublicTreeWishDto, triggerEl: HTMLButtonElement | null) {
    if (onSelectWish) {
      onSelectWish(wish, triggerEl);
      return;
    }
    lastTriggerRef.current = triggerEl;
    setSelectedWish(wish);
  }

  function handleOrnamentKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    publishedIndex: number
  ) {
    if (publishedSlots.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (publishedIndex + 1) % publishedSlots.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex =
        (publishedIndex - 1 + publishedSlots.length) % publishedSlots.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = publishedSlots.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextItem = publishedSlots[nextIndex];
      if (nextItem) {
        triggerButtonRefs.current.get(nextItem.wish.id)?.focus();
      }
    }
  }

  const publishedCount = publishedSlots.length;

  return (
    <section
      aria-labelledby={showHeader ? headingId : undefined}
      aria-label={showHeader ? undefined : heading}
      data-testid="tree-fallback-2d"
      className={
        transparentStage
          ? "rounded-2xl p-2 text-[#fdf8ee] sm:p-4"
          : "rounded-2xl border border-[#d6b477]/45 bg-[#2a0d19] p-4 text-[#fdf8ee] shadow-lg sm:p-6"
      }
    >
      {showHeader && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id={headingId} className="text-lg font-bold text-[#e8cea0] sm:text-xl">
              {heading}
            </h2>
            <p className="mt-1 text-xs text-[#fdf8ee]/80 sm:text-sm" role="status" aria-live="polite">
              {publishedCount} published {publishedCount === 1 ? "wish" : "wishes"} displayed across{" "}
              {TREE_WISH_MAX_CAPACITY} fixed ornament slots.
            </p>
          </div>

          <div
            role="group"
            aria-label="Tree display mode"
            className="inline-flex rounded-lg border border-[#d6b477]/40 bg-[#1a070f] p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode("tree")}
              aria-pressed={viewMode === "tree"}
              className={`min-h-10 rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3d9a4] sm:text-sm ${
                viewMode === "tree"
                  ? "bg-[#d6b477] text-[#2a0d19]"
                  : "text-[#fdf8ee] hover:bg-white/10"
              }`}
            >
              2D Tree View
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`min-h-10 rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3d9a4] sm:text-sm ${
                viewMode === "list"
                  ? "bg-[#d6b477] text-[#2a0d19]"
                  : "text-[#fdf8ee] hover:bg-white/10"
              }`}
            >
              Semantic List View
            </button>
          </div>
        </div>
      )}

      {viewMode === "tree" ? (
        <div className={transparentStage ? "mt-2" : "mt-5"}>
          <div
            className={
              transparentStage
                ? "relative mx-auto aspect-[4/5] w-full max-w-[460px] overflow-hidden rounded-xl bg-transparent"
                : "relative mx-auto aspect-[4/5] w-full max-w-[540px] overflow-hidden rounded-xl border border-[#d6b477]/30 bg-gradient-to-b from-[#17060d] via-[#230a14] to-[#12050a]"
            }
            role="region"
            aria-label={`Interactive 2D Christmas Tree with ${publishedCount} published ornaments across ${TREE_WISH_MAX_CAPACITY} permanent slots`}
          >
            {/* Decorative 2D Evergreen Silhouette (SVG, no WebGL/Three.js) */}
            <svg
              viewBox="0 0 400 500"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <linearGradient id="treeTierGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#228b4e" />
                  <stop offset="55%" stopColor="#14532d" />
                  <stop offset="100%" stopColor="#0d331e" />
                </linearGradient>
                <radialGradient id="starGlowGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fde047" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Soft contact shadow */}
              <ellipse cx="200" cy="466" rx="124" ry="16" fill="#12050a" opacity="0.38" />

              {/* Burgundy/gold tree stand & wooden trunk */}
              <rect x="182" y="408" width="36" height="46" rx="4" fill="#5c3a21" />
              <path
                d="M158 450 L242 450 L250 465 L150 465 Z"
                fill="#6b1d35"
                stroke="#d6b477"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />

              {/* Layered evergreen pine tiers */}
              <polygon
                points="200,198 62,416 338,416"
                fill="url(#treeTierGrad)"
                stroke="#d6b477"
                strokeOpacity="0.38"
                strokeWidth="1.8"
              />
              <polygon
                points="200,116 96,282 304,282"
                fill="url(#treeTierGrad)"
                stroke="#d6b477"
                strokeOpacity="0.42"
                strokeWidth="1.8"
              />
              <polygon
                points="200,38 134,164 266,164"
                fill="url(#treeTierGrad)"
                stroke="#d6b477"
                strokeOpacity="0.46"
                strokeWidth="1.8"
              />

              {/* Subtle warm gold garland curves */}
              <path
                d="M148 152 Q200 176 252 152 M112 264 Q200 296 288 264 M82 382 Q200 418 318 382"
                fill="none"
                stroke="#f3d9a4"
                strokeOpacity="0.42"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Restrained static warm fairy lights */}
              {[
                [182, 108],
                [216, 128],
                [162, 162],
                [238, 174],
                [144, 214],
                [204, 224],
                [256, 238],
                [122, 276],
                [180, 294],
                [244, 286],
                [106, 342],
                [164, 360],
                [232, 354],
                [288, 366],
              ].map(([cx, cy], idx) => (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r="3.2"
                  fill="#fef08a"
                  opacity="0.88"
                />
              ))}

              {/* Vector 5-point Bethlehem star with soft glow */}
              <circle cx="200" cy="30" r="24" fill="url(#starGlowGrad)" />
              <polygon
                points="200,12 205,23 217,24 208,32 211,44 200,38 189,44 192,32 183,24 195,23"
                fill="#fbbf24"
                stroke="#fef08a"
                strokeWidth="1.2"
              />
            </svg>

            {/* 150 Deterministic Slots — Hidden/Unclaimed stay reserved, Published are interactive */}
            {projectedSlots.map((item) => {
              if (!item.wish) {
                return (
                  <span
                    key={item.slot.slotIndex}
                    data-slot-index={item.slot.slotIndex}
                    data-slot-state="reserved"
                    aria-hidden="true"
                    style={{
                      left: `${item.leftPercent}%`,
                      top: `${item.topPercent}%`,
                    }}
                    className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d6b477]/25"
                  />
                );
              }

              const wish = item.wish;
              const meta = ORNAMENT_METADATA[wish.ornamentType];
              const isHighlighted = highlightWishId === wish.id;
              const pubIdx = publishedSlots.findIndex((p) => p.wish.id === wish.id);

              return (
                <button
                  key={item.slot.slotIndex}
                  ref={(el) => {
                    if (el) triggerButtonRefs.current.set(wish.id, el);
                    else triggerButtonRefs.current.delete(wish.id);
                  }}
                  type="button"
                  data-slot-index={item.slot.slotIndex}
                  data-wish-id={wish.id}
                  data-slot-state="published"
                  onClick={(e) => openWishDetail(wish, e.currentTarget)}
                  onKeyDown={(e) => handleOrnamentKeyDown(e, pubIdx)}
                  aria-label={`Slot ${item.slot.slotIndex}: ${meta.label} wish by ${wish.displayName ?? "Anonymous CMS Member"}`}
                  style={{
                    left: `${item.leftPercent}%`,
                    top: `${item.topPercent}%`,
                    backgroundColor: meta.colorHex,
                    color: meta.accentHex,
                  }}
                  className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-xs font-bold shadow transition-transform hover:scale-110 focus-visible:z-20 focus-visible:scale-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] sm:h-8 sm:w-8 ${
                    isHighlighted
                      ? "z-10 border-2 border-[#fef08a] ring-2 ring-[#fef08a]/60"
                      : "border-[#f3d9a4]/80"
                  }`}
                >
                  <span aria-hidden="true">{meta.symbol}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-xs text-[#fdf8ee]/75">
            Tip: Use Tab or Arrow keys to move between published ornaments, and Enter to read a wish.
          </p>
        </div>
      ) : (
        <div className="mt-5" data-testid="tree-semantic-list">
          {publishedSlots.length === 0 ? (
            <p className="rounded-lg border border-[#d6b477]/30 bg-[#1a070f] p-4 text-sm text-[#fdf8ee]/80">
              No published wishes are on the tree yet.
            </p>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-2">
              {publishedSlots.map(({ slot, wish }) => {
                const meta = ORNAMENT_METADATA[wish.ornamentType];
                return (
                  <li
                    key={slot.slotIndex}
                    data-slot-index={slot.slotIndex}
                    className="rounded-xl border border-[#d6b477]/35 bg-[#1a070f] p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#e8cea0]">
                      <span className="font-semibold">
                        <span aria-hidden="true">{meta.symbol} </span>
                        {meta.label}
                      </span>
                      <span>Slot #{slot.slotIndex}</span>
                    </div>
                    <p className="mt-2 text-sm text-[#fdf8ee]">{wish.message}</p>
                    <p className="mt-2 text-xs text-[#fdf8ee]/75">
                      — {wish.displayName ?? "Anonymous CMS Member"}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {/* Accessible Native Dialog for Inspecting a Wish */}
      {!onSelectWish && (
        <TreeWishDetailDialog
          wish={selectedWish}
          onClose={() => setSelectedWish(null)}
          restoreFocusToRef={lastTriggerRef}
        />
      )}
    </section>
  );
}
