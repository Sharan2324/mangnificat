"use client";

/**
 * HomepageWishTreeSection.tsx
 *
 * Phase 5A + Stage 5B-2 Milestone 3/6/7A — Immersive Christmas Room Stage
 *
 * - Feature-flagged via site.tree_hero_mode ("legacy" | "2d" | "3d").
 * - "legacy": returns null (zero TreeWish queries, zero Three.js).
 * - "2d" / "3d": renders an immersive Christmas living-room stage using local
 *   compressed WebP backdrops (/images/wish-tree-room-desktop.webp & mobile)
 *   with transparent WebGL Canvas compositing in 3D mode and seamless
 *   TreeFallback2D / Semantic List fallback inside the same room stage.
 * - Prominent "Leave a Wish" CTA rendered only when canSubmitWish is true.
 */

import React, { Component, useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { TreeFallback2D } from "@/components/tree/TreeFallback2D";
import { TreeWishDetailDialog } from "@/components/tree/TreeWishDetailDialog";
import {
  readPersistedTreeViewMode,
  resolveEffectiveTreeView,
  writePersistedTreeViewMode,
  type TreeViewMode,
} from "@/lib/festival/homepage-tree-controller";
import { detectWebGLSupport } from "@/lib/festival/tree-ornament-geometry";
import { ORNAMENT_METADATA } from "@/lib/festival/tree-ornament-meta";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  TREE_WISH_MAX_CAPACITY,
  type PublicTreeWishDto,
  type TreeHeroMode,
} from "@/lib/validation/tree-wish-schemas";

const HomepageTree3DCanvas = dynamic(() => import("./HomepageTree3DCanvas"), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-live="polite"
      data-testid="homepage-tree-3d-loading"
      className="flex h-[350px] w-full items-center justify-center rounded-xl bg-[#1a070f]/60 p-6 text-center text-[#fdf8ee] backdrop-blur-xs sm:h-[560px] lg:h-[620px]"
    >
      <div>
        <p className="font-semibold text-[#e8cea0]">
          Loading 3D Christmas Wish Tree…
        </p>
        <p className="mt-1 text-xs text-[#fdf8ee]/85">
          Preparing 150 deterministic ornament slots
        </p>
      </div>
    </div>
  ),
});

interface Tree3DErrorBoundaryProps {
  onError: (error: Error) => void;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface Tree3DErrorBoundaryState {
  hasError: boolean;
}

class Tree3DErrorBoundary extends Component<
  Tree3DErrorBoundaryProps,
  Tree3DErrorBoundaryState
> {
  state: Tree3DErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): Tree3DErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    this.props.onError(error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface HomepageWishTreeSectionProps {
  treeHeroMode: TreeHeroMode;
  wishes: PublicTreeWishDto[];
  treeWishError?: boolean;
  canSubmitWish?: boolean;
  variant?: "homepage" | "dedicated";
}

export function HomepageWishTreeSection({
  treeHeroMode,
  wishes,
  treeWishError = false,
  canSubmitWish = false,
  variant = "homepage",
}: HomepageWishTreeSectionProps) {
  const hydrated = useHydrated();
  const [userSelectedView, setUserSelectedView] = useState<TreeViewMode | null>(null);
  const [hasFatal3DError, setHasFatal3DError] = useState(false);
  const [selectedWish, setSelectedWish] = useState<PublicTreeWishDto | null>(null);
  const lastListTriggerRef = useRef<HTMLButtonElement | null>(null);

  const storedPreferredView = useMemo(() => {
    if (!hydrated || treeHeroMode === "legacy") return null;
    return readPersistedTreeViewMode();
  }, [hydrated, treeHeroMode]);

  const preferredView = userSelectedView ?? storedPreferredView;

  const webglAvailable = useMemo(() => {
    if (!hydrated || treeHeroMode !== "3d") return false;
    return detectWebGLSupport();
  }, [hydrated, treeHeroMode]);

  const effectiveView = resolveEffectiveTreeView({
    serverMode: treeHeroMode,
    hydrated,
    webglAvailable,
    hasFatal3DError,
    preferredView,
  });

  const handle3DFailure = useCallback(() => {
    setHasFatal3DError(true);
    setUserSelectedView((prev) => (prev === "list" ? "list" : "2d"));
  }, []);

  if (treeHeroMode === "legacy" || effectiveView === null) {
    return null;
  }

  const canUse3D =
    treeHeroMode === "3d" && hydrated && webglAvailable && !hasFatal3DError;
  const fallbackNoticeActive =
    treeHeroMode === "3d" &&
    hydrated &&
    (!webglAvailable || hasFatal3DError) &&
    effectiveView === "2d";

  function handleSelectView(nextMode: TreeViewMode) {
    if (nextMode === "3d" && !canUse3D) return;
    setSelectedWish(null);
    setUserSelectedView(nextMode);
    writePersistedTreeViewMode(nextMode);
  }

  const sortedPublishedWishes = [...wishes].sort(
    (a, b) => a.slotIndex - b.slotIndex
  );

  const isDedicated = variant === "dedicated";

  return (
    <section
      aria-labelledby={isDedicated ? undefined : "homepage-wish-tree-heading"}
      aria-label={isDedicated ? "Interactive Christmas Wish Tree" : undefined}
      data-testid="homepage-wish-tree-section"
      className="relative overflow-hidden rounded-2xl border-2 border-[#C89D54] bg-[#1a070f] text-[#fdf8ee] shadow-xl"
    >
      {/* Immersive Christmas Living Room Backdrop (local compressed WebP, zero external URLs) */}
      <div aria-hidden="true" className="pointer-events-none select-none">
        <picture>
          <source
            media="(max-width: 639px)"
            srcSet="/images/wish-tree-room-mobile.webp"
          />
          <img
            src="/images/wish-tree-room-desktop.webp"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
        </picture>
      </div>

      {/* Subtle top & bottom gradient scrims for accessible HUD contrast without obscuring center room */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#14050b]/80 via-transparent to-[#14050b]/85"
      />

      {/* Restrained warm fireplace ambient glow on the right hearth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-6%] bottom-[8%] h-56 w-56 rounded-full bg-[#f59e0b]/18 blur-3xl sm:h-72 sm:w-72"
      />

      <div className="relative z-10 flex flex-col justify-between gap-2.5 p-3 sm:gap-4 sm:p-6 lg:p-8">
        {/* Top HUD: Title (homepage only), Switcher & Prominent "Leave a Wish" CTA */}
        <div
          className={
            isDedicated
              ? "flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
              : "flex flex-col gap-2.5 sm:gap-4 lg:flex-row lg:items-start lg:justify-between"
          }
        >
          {isDedicated ? (
            <p
              role="status"
              aria-live="polite"
              className="storybook-sans inline-flex w-fit rounded-full border border-[#d6b477]/45 bg-[#1a070f]/80 px-3.5 py-1.5 text-xs font-medium text-[#fdf8ee] backdrop-blur-xs"
            >
              {sortedPublishedWishes.length} published{" "}
              {sortedPublishedWishes.length === 1 ? "wish" : "wishes"} across{" "}
              {TREE_WISH_MAX_CAPACITY} permanent slots
            </p>
          ) : (
            <div className="max-w-xl rounded-xl border border-[#d6b477]/35 bg-[#1a070f]/80 px-3.5 py-2.5 backdrop-blur-xs sm:px-4 sm:py-3">
              <p className="storybook-sans text-[11px] font-bold uppercase tracking-wider text-[#e8cea0] sm:text-xs">
                Magnificat 2026 · Community Keepsake
              </p>
              <h2
                id="homepage-wish-tree-heading"
                className="storybook-heading mt-0.5 text-xl font-bold text-[#fdf8ee] sm:text-3xl"
              >
                Christmas Wish Tree
              </h2>
              <p className="storybook-sans mt-0.5 text-xs text-[#fdf8ee]/90 sm:mt-1 sm:text-sm">
                Explore published Christmas wishes hung across{" "}
                {TREE_WISH_MAX_CAPACITY} permanent ornament slots.
              </p>
            </div>
          )}

          <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
            {treeHeroMode === "3d" && (
              <div
                role="group"
                aria-label="Wish tree display mode"
                data-testid="homepage-tree-mode-switcher"
                className="inline-flex flex-wrap gap-1 rounded-xl border border-[#d6b477]/50 bg-[#1a070f]/85 p-1 backdrop-blur-xs"
              >
                <button
                  type="button"
                  onClick={() => handleSelectView("3d")}
                  disabled={!canUse3D}
                  aria-pressed={effectiveView === "3d"}
                  data-testid="tree-mode-btn-3d"
                  className={`storybook-sans min-h-11 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${
                    effectiveView === "3d"
                      ? "bg-[#9B1C1C] text-white"
                      : "text-[#fdf8ee] hover:bg-white/10"
                  }`}
                >
                  3D Tree
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectView("2d")}
                  aria-pressed={effectiveView === "2d"}
                  data-testid="tree-mode-btn-2d"
                  className={`storybook-sans min-h-11 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] sm:text-sm ${
                    effectiveView === "2d"
                      ? "bg-[#9B1C1C] text-white"
                      : "text-[#fdf8ee] hover:bg-white/10"
                  }`}
                >
                  2D Tree
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectView("list")}
                  aria-pressed={effectiveView === "list"}
                  data-testid="tree-mode-btn-list"
                  className={`storybook-sans min-h-11 rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a] sm:text-sm ${
                    effectiveView === "list"
                      ? "bg-[#9B1C1C] text-white"
                      : "text-[#fdf8ee] hover:bg-white/10"
                  }`}
                >
                  Semantic List
                </button>
              </div>
            )}

            {canSubmitWish && (
              <Link
                href="/tree-wishes"
                data-testid="homepage-place-wish-cta"
                className="storybook-sans inline-flex min-h-11 items-center justify-center rounded-xl border border-[#f3d9a4]/70 bg-[#9B1C1C] px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-[#7F1D1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
              >
                Leave a Wish
              </Link>
            )}
          </div>
        </div>

        {/* Status Notices */}
        {treeWishError ? (
          <div
            role="alert"
            data-testid="homepage-wish-tree-error"
            className="storybook-sans rounded-xl border border-[#d6b477]/60 bg-[#1a070f]/90 p-4 text-sm text-[#fde68a] backdrop-blur-xs"
          >
            The Christmas Wish Tree is temporarily unavailable. All other
            Magnificat 2026 festival sections remain available below.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!isDedicated && (
                <p
                  role="status"
                  aria-live="polite"
                  className="storybook-sans inline-flex rounded-full border border-[#d6b477]/40 bg-[#1a070f]/75 px-3 py-1 text-xs font-medium text-[#fdf8ee] backdrop-blur-xs"
                >
                  {sortedPublishedWishes.length} published{" "}
                  {sortedPublishedWishes.length === 1 ? "wish" : "wishes"} across{" "}
                  {TREE_WISH_MAX_CAPACITY} fixed slots
                </p>
              )}

              {wishes.length === 0 && (
                <div
                  role="status"
                  data-testid="homepage-wish-tree-empty"
                  className="storybook-sans rounded-xl border border-[#d6b477]/40 bg-[#1a070f]/80 px-3.5 py-2 text-xs text-[#fdf8ee] backdrop-blur-xs"
                >
                  No published wishes yet — organizing-club members can hang the
                  first ornament.
                </div>
              )}
            </div>

            {fallbackNoticeActive && (
              <div
                role="status"
                data-testid="homepage-tree-2d-fallback-notice"
                className="storybook-sans rounded-xl border border-[#d6b477]/50 bg-[#1a070f]/85 px-4 py-2.5 text-xs text-[#fde68a] backdrop-blur-xs"
              >
                3D WebGL view is unavailable in this browser session. Displaying
                the accessible 2D Wish Tree inside the Christmas room.
              </div>
            )}

            {/* Central Immersive Tree Stage (Transparent 3D Canvas, Transparent 2D Fallback, or Semantic List) */}
            {effectiveView === "3d" && canUse3D ? (
              <div className="space-y-2">
                <Tree3DErrorBoundary
                  onError={handle3DFailure}
                  fallback={
                    <TreeFallback2D
                      wishes={wishes}
                      heading="Interactive 2D Wish Tree"
                      transparentStage
                      showHeader={false}
                      onSelectWish={(wish, triggerEl) => {
                        lastListTriggerRef.current = triggerEl;
                        setSelectedWish(wish);
                      }}
                    />
                  }
                >
                  <HomepageTree3DCanvas
                    wishes={wishes}
                    selectedWishId={selectedWish?.id ?? null}
                    onSelectWish={(wish) => setSelectedWish(wish)}
                    onWebGLError={handle3DFailure}
                  />
                </Tree3DErrorBoundary>
                <p className="storybook-sans mx-auto w-fit rounded-full border border-[#d6b477]/30 bg-[#1a070f]/75 px-3 py-1 text-center text-[11px] leading-snug text-[#fdf8ee] backdrop-blur-xs sm:px-4 sm:py-1.5 sm:text-xs">
                  Drag to rotate, scroll to zoom, and click any glowing ornament
                  to read its wish — or switch to 2D Tree / Semantic List for
                  full keyboard navigation.
                </p>
              </div>
            ) : effectiveView === "list" ? (
              <div
                data-testid="homepage-tree-semantic-list"
                className="rounded-2xl border border-[#d6b477]/45 bg-[#1a070f]/85 p-4 text-[#fdf8ee] shadow-lg backdrop-blur-xs sm:p-6"
              >
                {sortedPublishedWishes.length === 0 ? (
                  <p className="rounded-lg border border-[#d6b477]/30 bg-[#14050b]/80 p-4 text-sm text-[#fdf8ee]/85">
                    No published wishes are on the tree yet.
                  </p>
                ) : (
                  <ol className="grid gap-3 sm:grid-cols-2">
                    {sortedPublishedWishes.map((wish) => {
                      const meta = ORNAMENT_METADATA[wish.ornamentType];
                      return (
                        <li
                          key={wish.id}
                          data-slot-index={wish.slotIndex}
                          className="rounded-xl border border-[#d6b477]/35 bg-[#14050b]/85 p-4"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-[#e8cea0]">
                            <span className="font-semibold">
                              <span aria-hidden="true">{meta.symbol} </span>
                              {meta.label}
                            </span>
                            <span>Slot #{wish.slotIndex}</span>
                          </div>
                          <p className="mt-2 text-sm text-[#fdf8ee]">
                            {wish.message}
                          </p>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="text-xs text-[#fdf8ee]/80">
                              — {wish.displayName ?? "Anonymous CMS Member"}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                lastListTriggerRef.current = e.currentTarget;
                                setSelectedWish(wish);
                              }}
                              className="min-h-10 rounded-md border border-[#d6b477]/50 px-3 py-1 text-xs font-semibold text-[#e8cea0] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fef08a]"
                            >
                              Read Wish
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ) : (
              <TreeFallback2D
                wishes={wishes}
                heading="Interactive 2D Wish Tree"
                transparentStage
                showHeader={treeHeroMode !== "3d"}
                onSelectWish={
                  treeHeroMode === "3d"
                    ? (wish, triggerEl) => {
                        lastListTriggerRef.current = triggerEl;
                        setSelectedWish(wish);
                      }
                    : undefined
                }
              />
            )}

            {treeHeroMode === "3d" && (
              <TreeWishDetailDialog
                wish={selectedWish}
                onClose={() => setSelectedWish(null)}
                restoreFocusToRef={lastListTriggerRef}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}
