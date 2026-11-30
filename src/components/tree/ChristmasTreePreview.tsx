"use client";

/**
 * ChristmasTreePreview.tsx
 *
 * Phase 2 — Isolated 3D Renderer Foundation Wrapper
 * TEMPORARY DEVELOPMENT PREVIEW & VALIDATION HARNESS
 *
 * Owns WebGL capability detection, React ErrorBoundary, dynamic ssr:false
 * import of TreeCanvas, prefers-reduced-motion handling, mobile DPR policy,
 * and a lightweight accessible fallback. Not integrated into the homepage.
 */

import React, { Component, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import {
  CLOCK_EXCLUSION_VOLUME,
  MIN_WORST_CASE_SPACING,
  TREE_SLOTS,
  validateAllSlots,
} from "@/lib/festival/tree-slots";
import {
  detectWebGLSupport,
  measureAllOrnamentGeometryBounds,
} from "@/lib/festival/tree-ornament-geometry";

const TreeCanvas = dynamic(() => import("./TreeCanvas"), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-[#d6b477]/40 bg-[#2a0d19] p-6 text-center text-[#fdf8ee]"
      role="status"
      aria-live="polite"
    >
      <div>
        <p className="font-semibold text-[#e8cea0]">
          Loading 3D Christmas Tree Renderer…
        </p>
        <p className="mt-1 text-xs text-[#fdf8ee]/80">
          Temporary Phase 2 engineering placeholder ({TREE_SLOTS.length} slots)
        </p>
      </div>
    </div>
  ),
});

interface TreeErrorBoundaryProps {
  onError: (error: Error) => void;
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface TreeErrorBoundaryState {
  hasError: boolean;
}

class TreeErrorBoundary extends Component<
  TreeErrorBoundaryProps,
  TreeErrorBoundaryState
> {
  state: TreeErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): TreeErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    this.props.onError(error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface ChristmasTreePreviewProps {
  initialSimulateWebGLFailure?: boolean;
}

export default function ChristmasTreePreview({
  initialSimulateWebGLFailure = false,
}: ChristmasTreePreviewProps) {
  const hydrated = useHydrated();
  const { prefersReducedMotion, effectiveAnimationsEnabled } =
    useAnimationPreference();

  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [simulateWebGLFailure, setSimulateWebGLFailure] = useState(
    initialSimulateWebGLFailure
  );
  const [showClockExclusionBox, setShowClockExclusionBox] = useState(true);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    const updateViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const webglAvailable = useMemo(() => {
    if (!hydrated || simulateWebGLFailure) return false;
    return detectWebGLSupport();
  }, [hydrated, simulateWebGLFailure]);

  const slotValidation = useMemo(() => validateAllSlots(), []);
  const ornamentBounds = useMemo(() => measureAllOrnamentGeometryBounds(), []);

  const reducedMotionActive =
    prefersReducedMotion || !effectiveAnimationsEnabled;
  const shouldShowFallback = hydrated && (!webglAvailable || Boolean(runtimeError));

  const fallbackView = (
    <div
      data-testid="tree-webgl-fallback"
      role="region"
      aria-label="Christmas Tree 2D Fallback"
      className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-[#d6b477]/50 bg-[#2a0d19] p-6 text-center text-[#fdf8ee]"
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-[#d6b477]">
        Graceful Fallback Mode
      </p>
      <h2 className="mt-2 text-xl font-bold text-[#fdf8ee]">
        3D Tree Renderer Unavailable
      </h2>
      <p className="mt-2 max-w-md text-sm text-[#fdf8ee]/85">
        {runtimeError
          ? `Renderer initialization failed safely: ${runtimeError}`
          : simulateWebGLFailure
            ? "Simulated WebGL failure active. The page remains responsive with semantic tree metadata below."
            : "WebGL is not available in this browser environment. Semantic tree and countdown data remain accessible."}
      </p>
      <p className="mt-4 text-xs text-[#e8cea0]">
        150 deterministic slots · Min spacing{" "}
        {slotValidation.minMeasuredDistance.toFixed(4)} m · Clock exclusion
        clear
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <p className="text-xs font-bold uppercase tracking-wider">
          Temporary Engineering Placeholder — Phase 2 Validation Only
        </p>
        <p className="mt-1 text-sm">
          This preview renders procedural Three.js placeholder primitives to
          validate the Phase 1 150-slot geometry, ornament bounding radii, clock
          exclusion AABB, WebGL fallback, and reduced-motion behavior. It is not
          the final visual design and is isolated from the homepage.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setRuntimeError(null);
            setSimulateWebGLFailure((prev) => !prev);
          }}
          className="rounded-md border border-[#54182f] bg-white px-3 py-1.5 text-sm font-medium text-[#54182f] hover:bg-[#fdf8ee]"
        >
          {simulateWebGLFailure
            ? "Restore WebGL Renderer"
            : "Simulate WebGL Failure"}
        </button>

        <button
          type="button"
          onClick={() => setShowClockExclusionBox((prev) => !prev)}
          className="rounded-md border border-[#54182f] bg-white px-3 py-1.5 text-sm font-medium text-[#54182f] hover:bg-[#fdf8ee]"
        >
          {showClockExclusionBox
            ? "Hide Clock Exclusion Box"
            : "Show Clock Exclusion Box"}
        </button>

        <span
          data-testid="tree-motion-status"
          className="rounded-md bg-[#fdf8ee] px-3 py-1.5 text-xs font-medium text-[#54182f] border border-[#d6b477]/60"
        >
          Reduced motion: {reducedMotionActive ? "ACTIVE (static)" : "INACTIVE (auto-rotate)"}
        </span>

        <span
          data-testid="tree-dpr-policy"
          className="rounded-md bg-[#fdf8ee] px-3 py-1.5 text-xs font-medium text-[#54182f] border border-[#d6b477]/60"
        >
          DPR cap: {isMobileViewport ? "[1, 1.5] (mobile)" : "[1, 2] (desktop)"}
        </span>
      </div>

      <div
        role="img"
        aria-label="Temporary 3D procedural Christmas tree placeholder displaying 150 deterministic ornament slots and a clock exclusion zone"
        className="h-[460px] w-full overflow-hidden rounded-xl border border-[#d6b477]/50 bg-[#2a0d19]"
      >
        {!hydrated ? (
          <div className="flex h-full items-center justify-center text-sm text-[#fdf8ee]">
            Initializing preview…
          </div>
        ) : shouldShowFallback ? (
          fallbackView
        ) : (
          <TreeErrorBoundary
            onError={(err) => setRuntimeError(err.message)}
            fallback={fallbackView}
          >
            <TreeCanvas
              reducedMotion={reducedMotionActive}
              isMobileViewport={isMobileViewport}
              showClockExclusionBox={showClockExclusionBox}
              onCanvasReady={() => setCanvasReady(true)}
              onWebGLError={(err) => setRuntimeError(err.message)}
            />
          </TreeErrorBoundary>
        )}
      </div>

      {/* Semantic geometry & accessibility readout outside <canvas> */}
      <section
        aria-label="Phase 2 Geometry and Renderer Validation Metrics"
        className="grid gap-4 rounded-xl border border-[#d6b477]/50 bg-[#fdf8ee] p-5 text-sm text-[#3d1222] md:grid-cols-2"
      >
        <div>
          <h2 className="font-bold text-[#54182f]">
            Slot &amp; Clock Exclusion Verification
          </h2>
          <ul className="mt-2 space-y-1 text-xs">
            <li>
              Renderer status:{" "}
              <strong>
                {shouldShowFallback
                  ? "Fallback active"
                  : canvasReady
                    ? "WebGL canvas active"
                    : "Initializing"}
              </strong>
            </li>
            <li>
              Deterministic slots: <strong>{slotValidation.slotCount}</strong>{" "}
              (valid: {String(slotValidation.valid)})
            </li>
            <li>
              Min pairwise distance:{" "}
              <strong>{slotValidation.minMeasuredDistance.toFixed(4)} m</strong>{" "}
              (required &gt; {MIN_WORST_CASE_SPACING.toFixed(2)} m)
            </li>
            <li>
              Clock exclusion AABB: center ({CLOCK_EXCLUSION_VOLUME.cx},{" "}
              {CLOCK_EXCLUSION_VOLUME.cy}, {CLOCK_EXCLUSION_VOLUME.cz}), half
              extents ({CLOCK_EXCLUSION_VOLUME.halfWidth},{" "}
              {CLOCK_EXCLUSION_VOLUME.halfHeight},{" "}
              {CLOCK_EXCLUSION_VOLUME.halfDepth}) —{" "}
              <strong>{slotValidation.clockExcludedCount} violations</strong>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-bold text-[#54182f]">
            Placeholder Ornament Bounding Fit (14 Types)
          </h2>
          <p className="mt-1 text-xs">
            All 14 procedural primitives fit contract radii:{" "}
            <strong>
              {String(ornamentBounds.every((b) => b.fitsContractRadius))}
            </strong>
          </p>
          <div className="mt-2 max-h-40 overflow-y-auto rounded border border-[#d6b477]/40 bg-white p-2 text-[11px]">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#d6b477]/40 text-[#54182f]">
                  <th className="py-1">Type</th>
                  <th className="py-1">Contract</th>
                  <th className="py-1">Measured</th>
                  <th className="py-1">Fit</th>
                </tr>
              </thead>
              <tbody>
                {ornamentBounds.map((item) => (
                  <tr
                    key={item.ornamentType}
                    className="border-b border-[#d6b477]/20 last:border-b-0"
                  >
                    <td className="py-0.5 font-mono">{item.ornamentType}</td>
                    <td className="py-0.5">{item.contractRadius.toFixed(2)}m</td>
                    <td className="py-0.5">
                      {item.measuredBoundingSphereRadius.toFixed(4)}m
                    </td>
                    <td className="py-0.5">
                      {item.fitsContractRadius ? "PASS" : "FAIL"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
