"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

export type BrandLoadingKind = "boot" | "route";
export type BrandLoadingPhase = "active" | "exiting";

function PineHollyAccent() {
  return (
    <svg
      viewBox="0 0 120 22"
      aria-hidden="true"
      className="mb-3 h-4 w-24 opacity-90 sm:h-5 sm:w-28"
    >
      <path
        d="M12 14 Q36 5 54 11"
        fill="none"
        stroke="#1E5B3A"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M108 14 Q84 5 66 11"
        fill="none"
        stroke="#1E5B3A"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="54" cy="11" r="2.7" fill="#B91C1C" />
      <circle cx="66" cy="11" r="2.7" fill="#B91C1C" />
      <polygon points="60,3 62.2,8.4 68,8.8 63.5,12.4 65,18 60,14.6 55,18 56.5,12.4 52,8.8 57.8,8.4" fill="#D6B477" />
    </svg>
  );
}

function CmsFallbackBadge({ visible }: { visible: boolean }) {
  return (
    <div
      role="img"
      aria-label="Christ Music Society — Magnificate 2026"
      data-cms-logo-fallback="true"
      className={`${
        visible ? "flex" : "magnificat-crest-fallback hidden"
      } h-full w-full flex-col items-center justify-center rounded-full border border-[#D6B477] bg-[#FDF8EE] text-[#54182F]`}
    >
      <span className="storybook-heading text-2xl font-bold tracking-wider sm:text-3xl">
        CMS
      </span>
      <span className="storybook-sans text-[10px] font-semibold tracking-widest text-[#9B1C1C] uppercase">
        2026
      </span>
    </div>
  );
}

function BootLogoEmblem() {
  const imgRef = useRef<HTMLImageElement>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const img = imgRef.current;
    if (!logoFailed && img && img.complete && img.naturalWidth === 0) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setLogoFailed(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [logoFailed]);

  if (logoFailed) {
    return <CmsFallbackBadge visible />;
  }

  return (
    <>
      <Image
        ref={imgRef}
        src="/branding/cms-logo-animated.svg"
        alt="Christ Music Society"
        width={426}
        height={432}
        unoptimized
        loading="eager"
        fetchPriority="high"
        data-cms-boot-logo="true"
        onError={() => setLogoFailed(true)}
        className="magnificat-crest-img h-full w-full object-contain"
      />
      <CmsFallbackBadge visible={false} />
    </>
  );
}

export function BrandLoadingScreen({
  label = "Preparing your festive correspondence...",
  fullscreen = true,
  kind = "route",
  phase = "active",
}: {
  label?: string;
  fullscreen?: boolean;
  kind?: BrandLoadingKind;
  phase?: BrandLoadingPhase;
}) {
  const isExiting = phase === "exiting";

  const rootAttrs = {
    role: isExiting ? undefined : ("status" as const),
    "aria-live": isExiting ? undefined : ("polite" as const),
    "aria-busy": isExiting ? ("false" as const) : ("true" as const),
    "aria-hidden": isExiting ? ("true" as const) : undefined,
    suppressHydrationWarning: kind === "boot" ? true : undefined,
    "data-brand-loading-screen": fullscreen ? "fullscreen" : "inline",
    "data-boot-phase": phase,
    ...(kind === "boot"
      ? { "data-initial-boot-screen": "true" }
      : { "data-route-loading-screen": "true" }),
  };

  if (!fullscreen) {
    return (
      <div
        {...rootAttrs}
        className="magnificat-loader-surface relative flex min-h-[65dvh] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#D6B477]/50 px-6 py-12 text-center"
      >
        <LoaderCardContent label={label} />
      </div>
    );
  }

  return (
    <div
      {...rootAttrs}
      className={`pointer-events-none absolute inset-0 min-h-dvh w-full ${
        isExiting ? "pointer-events-none" : ""
      }`}
    >
      {/* Fullscreen burgundy painterly backdrop layered below active global snowfall (z-40 < z-45) */}
      <div
        aria-hidden="true"
        className={`magnificat-loader-surface magnificat-boot-fade fixed inset-0 z-40 ${
          isExiting ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
        }`}
      />

      {/* Storybook crest card layered above active snowfall (z-50 > z-45) so snow never obscures logo or text */}
      <div
        className={`magnificat-boot-fade fixed inset-0 z-50 flex flex-col items-center justify-center px-4 py-8 text-center sm:px-6 sm:py-12 ${
          isExiting ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100"
        }`}
      >
        <LoaderCardContent label={label} />
      </div>
    </div>
  );
}

function LoaderCardContent({ label }: { label: string }) {
  return (
    <div className="magnificat-loader-card relative flex w-full max-w-md flex-col items-center rounded-2xl border border-[#D6B477]/55 bg-[#461226]/90 px-6 py-8 shadow-2xl sm:px-8 sm:py-10">
      {/* Subtle Champagne Gold ornamental corner flourishes */}
      <span
        aria-hidden="true"
        className="magnificat-star-twinkle absolute top-3 left-4 text-sm text-[#D6B477]"
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className="magnificat-star-twinkle absolute top-3 right-4 text-sm text-[#E8CEA0]"
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className="magnificat-star-twinkle absolute bottom-3 left-4 text-xs text-[#E8CEA0]"
      >
        ✧
      </span>
      <span
        aria-hidden="true"
        className="magnificat-star-twinkle absolute bottom-3 right-4 text-xs text-[#D6B477]"
      >
        ✧
      </span>

      <PineHollyAccent />

      {/* High-contrast light parchment crest plate for original black CMS SVG artwork */}
      <div
        suppressHydrationWarning
        className="magnificat-crest-plate flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#D6B477] bg-[#FDF8EE] p-3 shadow-lg ring-1 ring-[#E8CEA0]/40 sm:h-36 sm:w-36 sm:p-4"
      >
        <BootLogoEmblem />
      </div>

      <p className="storybook-heading mt-5 text-xl font-bold tracking-wide text-[#E8CEA0] sm:mt-6 sm:text-2xl">
        Magnificate 2026
      </p>
      <p className="storybook-script mt-1 text-2xl text-[#D6B477] sm:text-3xl">
        Letters from Christmas
      </p>

      {label && (
        <p className="storybook-sans mt-4 max-w-xs text-xs font-medium tracking-wider text-[#FDF8EE]/95 sm:text-sm">
          {label}
        </p>
      )}

      {/* Subtle semantic indeterminate Christmas ribbon progress indicator */}
      <progress
        aria-label={label || "Loading Magnificate"}
        className="magnificat-boot-progress mt-4"
      />

      <p className="storybook-sans mt-4 text-[11px] uppercase tracking-[0.2em] text-[#D6B477]/90">
        Christ Music Society · Student Welfare Office
      </p>
    </div>
  );
}
