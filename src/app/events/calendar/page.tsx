import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Countdown & Advent Calendar | Magnificat 2026",
  description:
    "Follow the Christmas countdown, then open nine event letters on their scheduled dates in December 2026.",
};

export const dynamic = "force-dynamic";

export default async function ChristmasAdventCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  const params = await searchParams;
  redirect(params.preview === "1" ? "/?preview=1" : "/");
}
