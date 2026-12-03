/**
 * tree-wish-schemas.ts
 *
 * Phase 1 — Magnificat 2026 Christmas Tree Wish System
 * Zod validation schemas and shared constants for the Wish Tree feature.
 *
 * SCOPE: Contracts only. No DB, no API, no UI.
 */

import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

export const TREE_WISH_MAX_CAPACITY = 150 as const;
export const TREE_WISH_MAX_MESSAGE_LENGTH = 500 as const;
export const TREE_WISH_MAX_DISPLAY_NAME_LENGTH = 100 as const;
export const TREE_WISH_DEFAULT_DISPLAY_NAME = "Anonymous CMS Member" as const;

/** All 14 ornament types that can carry a member wish on the Christmas Tree. */
export const ORNAMENT_TYPES = [
  "CLASSIC_BAUBLE",
  "HEART",
  "GIFT",
  "STAR",
  "BOW",
  "SNOWFLAKE",
  "BELL",
  "CANDY_CANE",
  "PINECONE",
  "MUG",
  "ROCKING_HORSE",
  "CMS_LOGO",
  "CHOIR_WINDOW",
  "MAGNIFICAT",
] as const;

export type OrnamentType = (typeof ORNAMENT_TYPES)[number];

export type TreeWishModerationStatus = "PUBLISHED" | "HIDDEN_BY_MODERATOR";

// ─────────────────────────────────────────────────────────────────────────────
// Input schemas
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Schema for a club member submitting a new tree wish.
 * - ornamentType: one of the 14 allowed types.
 * - message: 1–500 characters after trimming; purely whitespace is rejected.
 * - displayName: optional nickname, max 100 chars. Absent → stored as null.
 */
export const createTreeWishSchema = z.object({
  slotIndex: z.number().int().min(1).max(TREE_WISH_MAX_CAPACITY).optional(),
  ornamentType: z.enum(ORNAMENT_TYPES, {
    message: `ornamentType must be one of: ${ORNAMENT_TYPES.join(", ")}`,
  }),
  message: z
    .string()
    .trim()
    .min(1, "Wish message must not be empty.")
    .max(
      TREE_WISH_MAX_MESSAGE_LENGTH,
      `Wish message must be at most ${TREE_WISH_MAX_MESSAGE_LENGTH} characters.`
    ),
  displayName: z
    .string()
    .trim()
    .max(
      TREE_WISH_MAX_DISPLAY_NAME_LENGTH,
      `Display name must be at most ${TREE_WISH_MAX_DISPLAY_NAME_LENGTH} characters.`
    )
    .optional(),
});

export type CreateTreeWishInput = z.infer<typeof createTreeWishSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Moderation schemas (admin only)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Schema for an admin moderating an existing tree wish.
 * - moderationStatus: either PUBLISHED (restore) or HIDDEN_BY_MODERATOR (suppress).
 * - moderationReason: optional free-text explanation (max 500 chars).
 */
export const moderateTreeWishSchema = z.object({
  moderationStatus: z.enum(["PUBLISHED", "HIDDEN_BY_MODERATOR"] as const, {
    message: 'moderationStatus must be "PUBLISHED" or "HIDDEN_BY_MODERATOR".',
  }),
  moderationReason: z
    .string()
    .trim()
    .max(500, "Moderation reason must be at most 500 characters.")
    .optional(),
});

export type ModerateTreeWishInput = z.infer<typeof moderateTreeWishSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Output / response DTOs (read-side, public)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Public representation of a wish displayed on the tree.
 * Never exposes internal user IDs or raw moderation metadata to anonymous visitors.
 */
export const publicTreeWishSchema = z.object({
  id: z.string().uuid(),
  ornamentType: z.enum(ORNAMENT_TYPES),
  message: z.string(),
  displayName: z.string().nullable(),
  slotIndex: z.number().int().min(1).max(TREE_WISH_MAX_CAPACITY),
  createdAt: z.string().datetime(),
});

export type PublicTreeWish = z.infer<typeof publicTreeWishSchema>;
export type PublicTreeWishDto = PublicTreeWish;

/**
 * Private representation of a member's own wish returned by GET /api/tree-wishes/my.
 * Includes the member's own moderationStatus so they know if their wish is hidden,
 * while never exposing moderationReason, moderator identity, or internal authorId.
 */
export const myTreeWishSchema = publicTreeWishSchema.extend({
  moderationStatus: z.enum(["PUBLISHED", "HIDDEN_BY_MODERATOR"]),
});

export type MyTreeWish = z.infer<typeof myTreeWishSchema>;
export type MyTreeWishDto = MyTreeWish;

/**
 * Status DTO returned to a club member checking their own wish state.
 * Tells the UI whether the member has already submitted, and if so, the wish details.
 */
export const myTreeWishStatusSchema = z.object({
  hasWish: z.boolean(),
  /**
   * "ELIGIBLE"         — member can submit a wish (capacity available, no existing wish).
   * "ALREADY_HAS_WISH" — member already submitted; show their wish.
   * "CAPACITY_FULL"    — all 150 slots are occupied.
   * "NOT_ELIGIBLE"     — member does not meet club membership / access requirements.
   */
  eligibilityStatus: z.enum([
    "ELIGIBLE",
    "ALREADY_HAS_WISH",
    "CAPACITY_FULL",
    "NOT_ELIGIBLE",
  ]),
  wish: myTreeWishSchema.nullable(),
});

export type MyTreeWishStatus = z.infer<typeof myTreeWishStatusSchema>;
export type MyTreeWishStatusDto = MyTreeWishStatus;

// ─────────────────────────────────────────────────────────────────────────────
// Feature-flag contract (no persistence implementation in Phase 1)
// ─────────────────────────────────────────────────────────────────────────────

export const SITE_TREE_HERO_MODE_SETTING_KEY = "site.tree_hero_mode" as const;

export const TREE_HERO_MODES = ["3d", "2d", "legacy"] as const;
export type TreeHeroMode = (typeof TREE_HERO_MODES)[number];

export const DEFAULT_TREE_HERO_MODE: TreeHeroMode = "legacy";

export const treeHeroModeSchema = z.enum(TREE_HERO_MODES, {
  message: `treeHeroMode must be one of: ${TREE_HERO_MODES.join(", ")}`,
});

export function parseTreeHeroMode(
  input: unknown,
  fallback: TreeHeroMode = DEFAULT_TREE_HERO_MODE
): TreeHeroMode {
  if (typeof input === "string") {
    const normalized = input.trim().toLowerCase();
    const parsed = treeHeroModeSchema.safeParse(normalized);
    if (parsed.success) return parsed.data;
  } else if (input && typeof input === "object" && !Array.isArray(input)) {
    const mode = (input as Record<string, unknown>).mode;
    if (typeof mode === "string") {
      const parsed = treeHeroModeSchema.safeParse(mode.trim().toLowerCase());
      if (parsed.success) return parsed.data;
    }
  }
  return fallback;
}
