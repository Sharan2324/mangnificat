/**
 * homepage-tree-3d.ts
 *
 * Stage 5B-2 Milestone 2 — Pure 3D Tree Renderer Logic & Policies
 *
 * Zero Three.js, React, or DOM imports so deterministic slot mapping,
 * defensive validation, and motion/visibility/DPR policies can be tested
 * reliably without a WebGL context.
 */

import { TREE_SLOTS, type TreeSlot } from "@/lib/festival/tree-slots";
import {
  ORNAMENT_TYPES,
  TREE_WISH_MAX_CAPACITY,
  type OrnamentType,
  type PublicTreeWishDto,
} from "@/lib/validation/tree-wish-schemas";

const VALID_ORNAMENT_TYPE_SET = new Set<string>(ORNAMENT_TYPES);

export interface MappedTreeSlot3D {
  slot: TreeSlot;
  wish: PublicTreeWishDto | null;
}

export interface DeterministicSlotMap3D {
  entries: MappedTreeSlot3D[];
  publishedByType: Map<
    OrnamentType,
    Array<{ slot: TreeSlot; wish: PublicTreeWishDto }>
  >;
  emptySlots: TreeSlot[];
  publishedCount: number;
  ignoredCount: number;
}

function isValidPublicWish(wish: unknown): wish is PublicTreeWishDto {
  if (!wish || typeof wish !== "object") return false;
  const candidate = wish as Partial<PublicTreeWishDto>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.slotIndex === "number" &&
    Number.isInteger(candidate.slotIndex) &&
    candidate.slotIndex >= 1 &&
    candidate.slotIndex <= TREE_WISH_MAX_CAPACITY &&
    typeof candidate.ornamentType === "string" &&
    VALID_ORNAMENT_TYPE_SET.has(candidate.ornamentType) &&
    typeof candidate.message === "string"
  );
}

/**
 * Maps public wishes onto the exact 150 deterministic TREE_SLOTS without
 * compaction, reordering, or duplicate slot assignment.
 */
export function buildDeterministicSlotMap3D(
  wishes: readonly PublicTreeWishDto[] | null | undefined
): DeterministicSlotMap3D {
  const wishBySlot = new Map<number, PublicTreeWishDto>();
  let ignoredCount = 0;

  if (Array.isArray(wishes)) {
    for (const wish of wishes) {
      if (!isValidPublicWish(wish) || wishBySlot.has(wish.slotIndex)) {
        ignoredCount += 1;
        continue;
      }
      wishBySlot.set(wish.slotIndex, wish);
    }
  }

  const entries: MappedTreeSlot3D[] = [];
  const publishedByType = new Map<
    OrnamentType,
    Array<{ slot: TreeSlot; wish: PublicTreeWishDto }>
  >();
  const emptySlots: TreeSlot[] = [];
  let publishedCount = 0;

  for (const slot of TREE_SLOTS) {
    const wish = wishBySlot.get(slot.slotIndex) ?? null;
    entries.push({ slot, wish });

    if (wish) {
      publishedCount += 1;
      const bucket = publishedByType.get(wish.ornamentType);
      if (bucket) {
        bucket.push({ slot, wish });
      } else {
        publishedByType.set(wish.ornamentType, [{ slot, wish }]);
      }
    } else {
      emptySlots.push(slot);
    }
  }

  return {
    entries,
    publishedByType,
    emptySlots,
    publishedCount,
    ignoredCount,
  };
}

export interface Tree3DFrameloopInput {
  reducedMotion: boolean;
  isInViewport: boolean;
  isDocumentHidden: boolean;
}

/**
 * Demand-based rendering when reduced motion is active, the canvas is scrolled
 * out of view, or the browser tab is hidden.
 */
export function resolveTree3DFrameloop({
  reducedMotion,
  isInViewport,
  isDocumentHidden,
}: Tree3DFrameloopInput): "always" | "demand" {
  if (reducedMotion || !isInViewport || isDocumentHidden) {
    return "demand";
  }
  return "always";
}

export function resolveTree3DDpr(isMobileViewport: boolean): [number, number] {
  return isMobileViewport ? [1, 1.5] : [1, 2];
}

export interface Tree3DCameraConfig {
  position: [number, number, number];
  fov: number;
  target: [number, number, number];
  minDistance: number;
  maxDistance: number;
}

export function resolveTree3DCamera(
  isMobileViewport: boolean
): Tree3DCameraConfig {
  return isMobileViewport
    ? {
        position: [0, 1.95, 6.7],
        fov: 48,
        target: [0, 1.92, 0],
        minDistance: 3.8,
        maxDistance: 10.0,
      }
    : {
        position: [0, 1.95, 6.2],
        fov: 45,
        target: [0, 1.92, 0],
        minDistance: 3.4,
        maxDistance: 9.5,
      };
}
