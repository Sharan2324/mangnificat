import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANIMATION_PREFERENCE_STORAGE_KEY } from "@/components/branding/AnimationPreferenceProvider";
import { SnowfallOverlay } from "@/components/branding/SnowfallOverlay";
import {
  generateSnowflakes,
  SITE_SNOWFLAKES,
  SNOW_DESKTOP_COUNT,
  SNOW_MOBILE_COUNT,
} from "@/lib/festival/snowfall";

describe("Site-Wide Christmas Snowfall Effect & Motion Preference", () => {
  it("generates bounded, deterministic snowflake distributions with fewer mobile particles", () => {
    const first = generateSnowflakes();
    const second = generateSnowflakes();

    expect(first).toEqual(second);
    expect(first).toEqual(SITE_SNOWFLAKES);
    expect(first).toHaveLength(SNOW_DESKTOP_COUNT);

    const coreFlakes = first.filter((f) => f.tier === "core");
    const desktopFlakes = first.filter((f) => f.tier === "desktop");

    expect(coreFlakes).toHaveLength(SNOW_MOBILE_COUNT);
    expect(desktopFlakes.length).toBeGreaterThan(0);
    expect(SNOW_MOBILE_COUNT).toBeLessThan(SNOW_DESKTOP_COUNT);

    for (const flake of first) {
      expect(flake.xPercent).toBeGreaterThanOrEqual(2);
      expect(flake.xPercent).toBeLessThanOrEqual(98);
      expect(flake.sizePx).toBeGreaterThanOrEqual(3);
      expect(flake.sizePx).toBeLessThanOrEqual(6);
      expect(flake.opacity).toBeGreaterThanOrEqual(0.3);
      expect(flake.opacity).toBeLessThanOrEqual(0.65);
      expect(flake.durationSec).toBeGreaterThanOrEqual(14);
      expect(flake.durationSec).toBeLessThanOrEqual(27);
      // Negative delay distributes snow smoothly on initial paint
      expect(flake.delaySec).toBeLessThan(0);
      expect(Math.abs(flake.driftPx)).toBeGreaterThanOrEqual(10);
      expect(Math.abs(flake.driftPx)).toBeLessThanOrEqual(25);
    }
  });

  it("renders non-interactive aria-hidden snow overlay and supports global pause state override", () => {
    const activeHtml = renderToStaticMarkup(createElement(SnowfallOverlay));
    expect(activeHtml).toContain('aria-hidden="true"');
    expect(activeHtml).toContain('data-snowfall-layer="true"');
    expect(activeHtml).toContain('data-animations-enabled="true"');
    expect(activeHtml).toContain('data-snowflake-tier="core"');
    expect(activeHtml).toContain('data-snowflake-tier="desktop"');
    expect(activeHtml).not.toContain("<button");
    expect(activeHtml).not.toContain("<a ");
    expect(activeHtml).not.toContain("tabindex");

    const pausedHtml = renderToStaticMarkup(
      createElement(SnowfallOverlay, { enabledOverride: false })
    );
    expect(pausedHtml).toContain('data-animations-enabled="false"');
    expect(ANIMATION_PREFERENCE_STORAGE_KEY).toBe(
      "magnificate:animations-enabled"
    );
  });

  it("integrates snowfall once in root layout and respects reduced motion, containment, and responsive CSS rules", () => {
    const rootLayoutPath = path.resolve(process.cwd(), "src/app/layout.tsx");
    const globalsCssPath = path.resolve(process.cwd(), "src/app/globals.css");

    const layoutSource = fs.readFileSync(rootLayoutPath, "utf8");
    const cssSource = fs.readFileSync(globalsCssPath, "utf8");

    expect(layoutSource).toContain("AnimationPreferenceProvider");
    expect(layoutSource).toContain("<SnowfallOverlay />");
    expect(layoutSource).not.toContain("three");

    expect(cssSource).toContain(".magnificate-snow-layer");
    expect(cssSource).toContain("pointer-events: none;");
    expect(cssSource).toContain("overflow: clip;");
    expect(cssSource).toContain("contain: layout style paint;");
    expect(cssSource).toContain('[data-snowflake-tier="desktop"]');
    expect(cssSource).toContain("magnificat-snowfall-drift");
    expect(cssSource).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(cssSource).toContain("@media (prefers-reduced-motion: reduce)");
    expect(cssSource).toContain("@media (forced-colors: active)");
  });
});
