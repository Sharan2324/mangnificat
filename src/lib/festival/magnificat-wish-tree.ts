import { getSlotByIndex } from "@/lib/festival/tree-slots";
import { TREE_WISH_DEFAULT_DISPLAY_NAME, type OrnamentType as DatabaseOrnamentType, type PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";
import type { OrnamentType, WishOrnament } from "@/components/tree/MagnificatWishTree";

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
  return {
    x: Number((slot.x * 1.75).toFixed(3)),
    y: Number((slot.y * 2).toFixed(3)),
    z: Number((slot.z * 1.75).toFixed(3)),
  };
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
    createdAt: wish.createdAt,
  };
}
