import type { Metadata } from "next";
import ChristmasTreePreview from "@/components/tree/ChristmasTreePreview";

export const metadata: Metadata = {
  title: "Tree Renderer Preview (Phase 2) | Magnificat 2026",
  description:
    "Temporary isolated Phase 2 Three.js / React Three Fiber engineering preview.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function TreePreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ simulateWebGLFailure?: string }>;
}) {
  const params = await searchParams;
  const simulateWebGLFailure = params.simulateWebGLFailure === "1";

  return (
    <div className="mx-auto max-w-5xl px-4 py-4">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#54182f]">
          Magnificat 2026 · Phase 2 Isolated Engineering Preview
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#3d1222]">
          3D Christmas Tree Renderer Foundation
        </h1>
      </header>

      <ChristmasTreePreview
        initialSimulateWebGLFailure={simulateWebGLFailure}
      />
    </div>
  );
}
