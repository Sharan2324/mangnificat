import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChristmasEventLetter } from "@/components/public/ChristmasEventLetter";
import {
  getChristmasAdventEventBySlug,
  resolveChristmasAdventEventAccess,
} from "@/lib/festival/christmas-advent";
import { getCurrentAuthContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
}): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const event = getChristmasAdventEventBySlug(slug);
  const access = resolveChristmasAdventEventAccess(slug, new Date());
  const previewAllowed = query.preview === "1" && await isCurrentUserAdmin();

  if (!event || (!access?.isUnlocked && !previewAllowed)) {
    return { title: "Event Not Found" };
  }

  return { title: event.title, description: event.tagline };
}

export default async function EventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const access = resolveChristmasAdventEventAccess(slug, new Date());
  const previewMode = query.preview === "1" && await isCurrentUserAdmin();

  if (!access || (!access.isUnlocked && !previewMode)) {
    notFound();
  }

  let displayName: string | null = null;
  try {
    const auth = await getCurrentAuthContext();
    displayName = auth?.user.name ?? null;
  } catch {
    displayName = null;
  }

  return (
    <ChristmasEventLetter
      event={access.event}
      displayName={displayName}
      previewMode={previewMode}
    />
  );
}

async function isCurrentUserAdmin(): Promise<boolean> {
  try {
    const auth = await getCurrentAuthContext();
    return auth?.user.roles.includes("ADMIN") ?? false;
  } catch {
    return false;
  }
}
