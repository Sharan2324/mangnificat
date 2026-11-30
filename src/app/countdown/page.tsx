import type { Metadata } from "next";
import { CountdownStorybookExperience } from "@/components/countdown/CountdownStorybookExperience";
import { getPublicCountdownPageData } from "@/server/services/public-site.service";

export const metadata: Metadata = {
  title: "Christmas Countdown — Magnificat 2026",
  description:
    "Follow Santa's Christmas Eve storybook journey and the live Asia/Kolkata (IST) countdown to Magnificat 2026 on December 1–12, 2026.",
};

export const dynamic = "force-dynamic";

export default async function DedicatedCountdownPage() {
  const data = await getPublicCountdownPageData();

  return (
    <CountdownStorybookExperience
      initialSnapshot={data.countdown}
      festivalDates={data.festivalDates}
      musicConfig={data.musicConfig}
      publicEventCount={data.publicEventCount}
      highlightBlocks={data.highlightBlocks}
    />
  );
}
