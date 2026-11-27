export type SnowflakeTier = "core" | "desktop";

export interface SnowflakeSpec {
  id: string;
  tier: SnowflakeTier;
  xPercent: number;
  sizePx: number;
  opacity: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
}

export const SNOW_DESKTOP_COUNT = 24;
export const SNOW_MOBILE_COUNT = 12;

/**
 * Deterministic low-discrepancy fractional sequence for zero-SSR-mismatch,
 * naturally staggered snowfall distribution across desktop and mobile viewports.
 */
function seededFraction(index: number, primeSalt: number): number {
  const value = Math.sin((index + 1) * primeSalt + 0.37) * 43758.5453123;
  return value - Math.floor(value);
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Generates an evenly stratified list of subtle snowflakes:
 * - First `mobileCount` ("core") flakes span the entire width & vertical phase
 *   so mobile screens remain atmospheric without excess density.
 * - Remaining flakes ("desktop") enrich wider viewports (`>= 48rem`) only.
 */
export function generateSnowflakes(
  desktopCount: number = SNOW_DESKTOP_COUNT,
  mobileCount: number = SNOW_MOBILE_COUNT
): readonly SnowflakeSpec[] {
  const safeTotal = Math.max(0, desktopCount);
  const safeCore = Math.min(safeTotal, Math.max(0, mobileCount));

  return Array.from({ length: safeTotal }, (_, index) => {
    const tier: SnowflakeTier = index < safeCore ? "core" : "desktop";
    const tierIndex = tier === "core" ? index : index - safeCore;
    const tierTotal = tier === "core" ? safeCore : Math.max(1, safeTotal - safeCore);

    // Stratify horizontal bins per tier so snowflakes never clump in columns.
    const binWidth = 94 / Math.max(1, tierTotal);
    const binJitter = seededFraction(index, 12.9898) * binWidth * 0.8;
    const xPercent = roundTo(3 + tierIndex * binWidth + binJitter, 2);

    const sizePx = roundTo(3.2 + seededFraction(index, 78.233) * 2.3, 2); // 3.2px – 5.5px
    const opacity = roundTo(0.34 + seededFraction(index, 39.425) * 0.24, 2); // 0.34 – 0.58
    const durationSec = roundTo(15 + seededFraction(index, 93.989) * 11, 2); // 15s – 26s

    // Stratify vertical entry phase into [0.10, 0.84] so initial paint already shows mid-air flakes.
    const basePhase = (tierIndex + 0.5) / Math.max(1, tierTotal);
    const phaseJitter = (seededFraction(index, 51.173) - 0.5) * (0.6 / Math.max(1, tierTotal));
    const phase = Math.min(0.84, Math.max(0.1, 0.1 + basePhase * 0.72 + phaseJitter));
    const delaySec = roundTo(-(phase * durationSec), 2);

    const driftDirection = index % 2 === 0 ? 1 : -1;
    const driftMagnitude = 10 + seededFraction(index, 64.719) * 14; // 10px – 24px
    const driftPx = roundTo(driftDirection * driftMagnitude, 1);

    return {
      id: `flake-${index + 1}`,
      tier,
      xPercent,
      sizePx,
      opacity,
      durationSec,
      delaySec,
      driftPx,
    };
  });
}

export const SITE_SNOWFLAKES: readonly SnowflakeSpec[] = generateSnowflakes();
