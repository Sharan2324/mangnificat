"use client";

import type { CSSProperties } from "react";
import { SITE_SNOWFLAKES, type SnowflakeSpec } from "@/lib/festival/snowfall";
import { useAnimationPreference } from "./AnimationPreferenceProvider";

export function SnowfallOverlay({
  snowflakes = SITE_SNOWFLAKES,
  enabledOverride,
}: {
  snowflakes?: readonly SnowflakeSpec[];
  enabledOverride?: boolean;
}) {
  const { animationsEnabled, prefersReducedMotion, effectiveAnimationsEnabled } =
    useAnimationPreference();

  const enabled =
    enabledOverride !== undefined
      ? enabledOverride && !prefersReducedMotion
      : effectiveAnimationsEnabled;

  return (
    <div
      aria-hidden="true"
      data-snowfall-layer="true"
      data-user-animations-enabled={animationsEnabled ? "true" : "false"}
      data-animations-enabled={enabled ? "true" : "false"}
      data-reduced-motion={prefersReducedMotion ? "true" : "false"}
      className="magnificate-snow-layer"
    >
      {snowflakes.map((flake) => (
        <span
          key={flake.id}
          data-snowflake-tier={flake.tier}
          className="magnificate-snowflake"
          style={
            {
              "--snow-x": `${flake.xPercent}%`,
              "--snow-size": `${flake.sizePx}px`,
              "--snow-opacity": String(flake.opacity),
              "--snow-duration": `${flake.durationSec}s`,
              "--snow-delay": `${flake.delaySec}s`,
              "--snow-drift": `${flake.driftPx}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
