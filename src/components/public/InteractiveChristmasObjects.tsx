"use client";

import Link from "next/link";
import { useState } from "react";
import { INTERACTIVE_CHRISTMAS_OBJECTS } from "@/lib/festival/themes";
import { SantaCompanion } from "./StorybookArt";

export function InteractiveChristmasObjects() {
  const [selectedId, setSelectedId] = useState(
    INTERACTIVE_CHRISTMAS_OBJECTS[0]!.id
  );
  const [motionPaused, setMotionPaused] = useState(false);

  const selected =
    INTERACTIVE_CHRISTMAS_OBJECTS.find((item) => item.id === selectedId) ??
    INTERACTIVE_CHRISTMAS_OBJECTS[0]!;

  return (
    <section
      aria-labelledby="interactive-props-heading"
      data-motion-paused={motionPaused ? "true" : "false"}
      className="storybook-stage storybook-paper rounded-2xl p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6C5A7] pb-4">
        <div>
          <h2
            id="interactive-props-heading"
            className="storybook-heading text-2xl font-bold text-[#7F1D1D]"
          >
            Interactive Christmas Keepsakes
          </h2>
          <p className="storybook-sans storybook-prose mt-1 text-sm text-[#44403C]">
            Select any illustrated keepsake on desktop or mobile to see Santa respond and jump directly to that part of the festival.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMotionPaused((prev) => !prev)}
          className="storybook-sans inline-flex min-h-11 items-center rounded-md border border-[#92400E] bg-white px-4 py-2 text-xs font-semibold text-[#78350F] hover:bg-[#FEF3C7]"
        >
          {motionPaused ? "Play animations" : "Pause animations"}
        </button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div
          role="group"
          aria-label="Christmas storybook objects"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
        >
          {INTERACTIVE_CHRISTMAS_OBJECTS.map((obj) => {
            const active = obj.id === selected.id;
            return (
              <button
                key={obj.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedId(obj.id)}
                className={`storybook-sans flex min-h-16 flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition-colors ${
                  active
                    ? "border-[#9B1C1C] bg-[#9B1C1C] text-white shadow-sm"
                    : "border-[#D6C5A7] bg-white text-[#1E1B18] hover:border-[#9B1C1C] hover:bg-[#FFF8F0]"
                }`}
              >
                <span className="text-sm font-bold">{obj.label}</span>
                <span
                  className={`mt-1 text-xs ${
                    active ? "text-[#FDE68A]" : "text-[#57534E]"
                  }`}
                >
                  {obj.tagline.split(" ").slice(0, 3).join(" ")}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#D6C5A7] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-4">
            <SantaCompanion pose={selected.santaPose} size="md" />
            <div className="min-w-44 flex-1">
              <p className="storybook-sans text-xs font-bold uppercase tracking-wider text-[#14532D]">
                {selected.label}
              </p>
              <h3 className="storybook-heading mt-0.5 text-xl font-bold text-[#1E1B18]">
                {selected.tagline}
              </h3>
              <p className="storybook-sans storybook-prose mt-2 text-sm text-[#44403C]">
                {selected.storyNote}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7DEC8] pt-3">
            <span className="storybook-sans text-xs font-medium text-[#57534E]">
              2D Storybook Prop · Pose: {selected.santaPose}
            </span>
            <Link
              href={selected.href}
              className="storybook-sans inline-flex min-h-11 items-center rounded-md bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F3F22]"
            >
              {selected.ctaLabel}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
