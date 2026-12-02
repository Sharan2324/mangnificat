import { ChristmasAdventCalendar } from "@/components/countdown/ChristmasAdventCalendar";
import { MagnificatWishTreeClient } from "@/components/tree/MagnificatWishTreeClient";
import { canSubmitTreeWish, getOrganizingClubMembership } from "@/lib/permissions/policy";
import { getChristmasAdventCalendarSnapshot } from "@/lib/festival/christmas-advent";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { mapPublicWishToMagnificatOrnament } from "@/lib/festival/magnificat-wish-tree";
import { logger } from "@/lib/logging/logger";
import { getPublicTreeWishes } from "@/server/services/tree-wish.service";
import type { PublicTreeWishDto } from "@/lib/validation/tree-wish-schemas";

export async function ChristmasAdventHome({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  const params = await searchParams;
  let isAdmin = false;
  let isSignedIn = false;
  let canSubmitWish = false;
  let canOpenEvents = false;
  try {
    const auth = await getCurrentAuthContext();
    isSignedIn = Boolean(auth);
    isAdmin = auth?.user.roles.includes("ADMIN") ?? false;
    canSubmitWish = canSubmitTreeWish(auth?.user);
    canOpenEvents = Boolean(getOrganizingClubMembership(auth?.user));
  } catch {
    isAdmin = false;
    isSignedIn = false;
    canSubmitWish = false;
        canOpenEvents = false;
  }

  const previewMode = isAdmin && params.preview === "1";
  const now = new Date();
  const snapshot = getChristmasAdventCalendarSnapshot(now, previewMode);
  let wishes: PublicTreeWishDto[] = [];
  try {
    wishes = await getPublicTreeWishes();
  } catch (error) {
    logger.warn("Unable to load public tree wishes for the homepage", {
      route: "/",
      error,
    });
  }

  return (
    <div className="space-y-8">
      <MagnificatWishTreeClient
        initialOrnaments={wishes.map(mapPublicWishToMagnificatOrnament)}
        canSubmitWish={canSubmitWish}
      />
      <ChristmasAdventCalendar
        snapshot={snapshot}
        canTogglePreview={isAdmin}
        previewMode={previewMode}
        canOpenEvents={canOpenEvents || (isAdmin && previewMode)}
        isSignedIn={isSignedIn}
      />
      {!isSignedIn && <section
        id="about"
        aria-labelledby="about-magnificat-heading"
        className="about-magnificat"
      >
        <p className="about-magnificat__eyebrow">Christ Music Society · CMS</p>
        <h2 id="about-magnificat-heading">About Magnificat</h2>
        <div className="about-magnificat__copy">
          <p>Dear CMS Family,</p>
          <p>
            Every Christmas, a letter finds its way to a heart, carrying stories of love,
            moments of joy, whispers of hope and countless reasons to be grateful.
          </p>
          <p>
            This season, we come together once again to write our own. As we celebrate the
            8th Edition of MAGNIFICAT — Letters from Christmas, we invite you to be part
            of a story that goes beyond words. Through every melody we sing, every note we
            play and every memory we create, we bring alive the beautiful message of Christmas.
          </p>
          <p>
            What began as a celebration of music has grown into a tradition that brings
            voices, cultures and hearts together. And now, it is our turn to add another
            chapter to its story.
          </p>
          <p>
            So, dear CMS family, let every voice become a message, every song a letter,
            and every heart a little brighter.
          </p>
          <p>Because this Christmas, we aren&apos;t just singing the story. We are becoming a part of it.</p>
          <p className="about-magnificat__signoff">With love,<br />CHRIST MUSIC SOCIETY</p>
        </div>
      </section>}
    </div>
  );
}
