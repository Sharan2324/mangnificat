/**
 * homepage-tree-controller.ts
 *
 * Stage 5B-2 Milestone 3 — Pure Mode Controller & Preference Persistence
 *
 * Deterministic view-mode resolution and safe localStorage persistence for
 * the homepage Wish Tree ("3d" | "2d" | "list"), strictly bounded by the
 * server-level feature flag (site.tree_hero_mode), WebGL availability, and
 * session runtime failure state.
 */

import type { TreeHeroMode } from "@/lib/validation/tree-wish-schemas";

export const TREE_VIEW_MODE_STORAGE_KEY = "magnificat:tree-view-mode" as const;

export const TREE_VIEW_MODES = ["3d", "2d", "list"] as const;
export type TreeViewMode = (typeof TREE_VIEW_MODES)[number];

export function parseStoredTreeViewMode(raw: unknown): TreeViewMode | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "3d" || normalized === "2d" || normalized === "list") {
    return normalized;
  }
  return null;
}

export function readPersistedTreeViewMode(): TreeViewMode | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredTreeViewMode(
      window.localStorage.getItem(TREE_VIEW_MODE_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function writePersistedTreeViewMode(mode: TreeViewMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TREE_VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Gracefully ignore storage quota / privacy mode errors
  }
}

export interface ResolveEffectiveTreeViewInput {
  serverMode: TreeHeroMode;
  hydrated: boolean;
  webglAvailable: boolean;
  hasFatal3DError: boolean;
  preferredView: TreeViewMode | null;
}

/**
 * Resolves the active homepage tree view without allowing stored preferences
 * to override the server feature flag, WebGL availability, or fatal 3D errors.
 */
export function resolveEffectiveTreeView({
  serverMode,
  hydrated,
  webglAvailable,
  hasFatal3DError,
  preferredView,
}: ResolveEffectiveTreeViewInput): TreeViewMode | null {
  if (serverMode === "legacy") {
    return null;
  }

  if (serverMode === "2d") {
    return preferredView === "list" ? "list" : "2d";
  }

  // serverMode === "3d"
  if (!hydrated) {
    // SSR-safe lightweight shell before client WebGL probe
    return "2d";
  }

  if (preferredView === "list") {
    return "list";
  }

  if (preferredView === "2d") {
    return "2d";
  }

  if (!webglAvailable || hasFatal3DError) {
    return "2d";
  }

  return "3d";
}
