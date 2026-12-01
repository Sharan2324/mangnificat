import type { Metadata } from "next";
import { ChristmasAdventHome } from "@/components/countdown/ChristmasAdventHome";

export const metadata: Metadata = {
  title: "Magnificat 2026 | Christmas Wish Tree",
  description:
    "Explore the Magnificat Christmas Wish Tree and open nine event letters on their scheduled dates in December 2026.",
};

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string | string[] }>;
}) {
  return <ChristmasAdventHome searchParams={searchParams} />;
}
