"use client";

import { MagnificatTree, type MagnificatTreeProps, type WishOrnament } from "@/components/tree/MagnificatWishTree";
import { DATABASE_ORNAMENT_BY_VISUAL_TYPE, mapPublicWishToMagnificatOrnament } from "@/lib/festival/magnificat-wish-tree";
import type { PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";

export function MagnificatWishTreeClient({
  initialOrnaments,
  canSubmitWish,
}: {
  initialOrnaments: WishOrnament[];
  canSubmitWish: boolean;
}) {
  const saveWish: NonNullable<MagnificatTreeProps["onSaveWish"]> = async (wish) => {
    const response = await fetch("/api/tree-wishes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
      body: JSON.stringify({
        ornamentType: DATABASE_ORNAMENT_BY_VISUAL_TYPE[wish.ornamentType],
        slotIndex: wish.slotIndex,
        message: wish.message,
        displayName: wish.isAnonymous ? undefined : wish.authorName,
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      throw new Error(result?.error?.message ?? "Your wish could not be saved. Please try again.");
    }

    const saved = mapPublicWishToMagnificatOrnament(result.data as PublicTreeWishDto);
    return saved;
  };

  return (
    <MagnificatTree
      eventTitle="Magnificat"
      eventYear="2026"
      subline="CHRISTMAS WISH TREE"
      eventDateDisplay="12 December 2026"
      eventTimeDisplay="11:00 AM ONWARDS"
      initialOrnaments={initialOrnaments}
      canSubmitWish={canSubmitWish}
      onSaveWish={saveWish}
    />
  );
}
