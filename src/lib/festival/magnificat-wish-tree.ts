import { getSlotByIndex, TREE_SLOTS } from "@/lib/festival/tree-slots";
import { TREE_WISH_DEFAULT_DISPLAY_NAME, type OrnamentType as DatabaseOrnamentType, type PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";
import type { OrnamentType, WishOrnament } from "@/components/tree/MagnificatWishTree";

export const MAGNIFICAT_TREE_FOLIAGE_TIERS = [
  { radius: 2.6, height: 2.6, y: 2.6 },
  { radius: 2.1, height: 2.4, y: 4.1 },
  { radius: 1.6, height: 2.1, y: 5.4 },
  { radius: 1.05, height: 1.7, y: 6.5 },
] as const;

const VISUAL_ORNAMENT_BY_DATABASE_TYPE: Record<DatabaseOrnamentType, OrnamentType> = {
  CLASSIC_BAUBLE: "gold_bauble",
  HEART: "red_bauble",
  GIFT: "gift_box",
  STAR: "gold_bauble",
  BOW: "red_bauble",
  SNOWFLAKE: "snowflake",
  BELL: "bell",
  CANDY_CANE: "candy_cane",
  PINECONE: "gold_bauble",
  MUG: "gift_box",
  ROCKING_HORSE: "gift_box",
  CMS_LOGO: "gold_bauble",
  CHOIR_WINDOW: "bell",
  MAGNIFICAT: "gold_bauble",
};

export const DATABASE_ORNAMENT_BY_VISUAL_TYPE: Record<OrnamentType, DatabaseOrnamentType> = {
  gold_bauble: "CLASSIC_BAUBLE",
  red_bauble: "HEART",
  gift_box: "GIFT",
  bell: "BELL",
  candy_cane: "CANDY_CANE",
  snowflake: "SNOWFLAKE",
};

/** Map fixed member-tree slots onto the larger supplied tree geometry. */
export function getMagnificatWishPosition(slotIndex: number) {
  const slot = getSlotByIndex(slotIndex);
  if (!slot) return { x: 0, y: 2.5, z: 0.5 };
  const y = 1.3 + slot.ny * 6.05;
  const radius = MAGNIFICAT_TREE_FOLIAGE_TIERS.reduce((outerRadius, tier) => {
    const baseY = tier.y - tier.height / 2;
    const topY = tier.y + tier.height / 2;
    if (y < baseY || y > topY) return outerRadius;
    const tierRadius = tier.radius * (1 - (y - baseY) / tier.height);
    return Math.max(outerRadius, tierRadius);
  }, 0) * 0.94;
  const sourceRadius = Math.hypot(slot.x, slot.z);
  if (sourceRadius === 0) return { x: 0, y: Number(y.toFixed(3)), z: 0 };

  return {
    x: Number(((slot.x / sourceRadius) * radius).toFixed(3)),
    y: Number(y.toFixed(3)),
    z: Number(((slot.z / sourceRadius) * radius).toFixed(3)),
  };
}

/** Return the closest still-available fixed tree location to a clicked point. */
export function getNearestMagnificatWishSlotIndex(
  position: { x: number; y: number; z: number },
  usedSlotIndexes: ReadonlySet<number>
): number | null {
  let nearestIndex: number | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const slot of TREE_SLOTS) {
    if (usedSlotIndexes.has(slot.slotIndex)) continue;
    const candidate = getMagnificatWishPosition(slot.slotIndex);
    const distance =
      (candidate.x - position.x) ** 2 +
      (candidate.y - position.y) ** 2 +
      (candidate.z - position.z) ** 2;
    if (distance < nearestDistance) {
      nearestIndex = slot.slotIndex;
      nearestDistance = distance;
    }
  }

  return nearestIndex;
}

export function mapPublicWishToMagnificatOrnament(wish: PublicTreeWishDto): WishOrnament {
  const isAnonymous = !wish.displayName || wish.displayName === TREE_WISH_DEFAULT_DISPLAY_NAME;
  return {
    id: wish.id,
    authorName: isAnonymous ? "Anonymous" : wish.displayName ?? "Anonymous",
    isAnonymous,
    message: wish.message,
    ornamentType: VISUAL_ORNAMENT_BY_DATABASE_TYPE[wish.ornamentType],
    position: getMagnificatWishPosition(wish.slotIndex),
    slotIndex: wish.slotIndex,
    createdAt: wish.createdAt,
  };
}
