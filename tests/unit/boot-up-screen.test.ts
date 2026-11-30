import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AnnouncementsLoading from "@/app/announcements/loading";
import GalleryLoading from "@/app/gallery/loading";
import ScheduleLoading from "@/app/schedule/loading";
import { BrandLoadingScreen } from "@/components/branding/BrandLoadingScreen";
import {
  BOOT_FAILSAFE_TIMEOUT_MS,
  BOOT_SEEN_STORAGE_KEY,
  InitialBootScreen,
  shouldRenderBootScreenForPath,
} from "@/components/branding/InitialBootScreen";

describe("Christmas Boot-Up Screen & Unified Loading Architecture", () => {
  it("renders the initial boot-up screen on SSR with CMS SVG, festive message, semantic progress bar, and no animate-spin", () => {
    const html = renderToStaticMarkup(createElement(InitialBootScreen));

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-initial-boot-screen="true"');
    expect(html).toContain('data-brand-loading-screen="fullscreen"');
    expect(html).toContain('data-boot-phase="active"');
    expect(html).toContain('src="/branding/cms-logo-animated.svg"');
    expect(html).toContain("Magnificat 2026");
    expect(html).not.toContain("Magnificate");
    expect(html).toContain("Letters from Christmas");
    expect(html).toContain("Preparing your Christmas journey...");
    expect(html).toContain('class="magnificat-boot-progress');
    expect(html).not.toContain("animate-spin");
  });

  it("exposes non-blocking exiting state and shares BrandLoadingScreen with route loading boundaries", () => {
    const exitingHtml = renderToStaticMarkup(
      createElement(BrandLoadingScreen, {
        kind: "boot",
        phase: "exiting",
        label: "Preparing your Christmas journey...",
      })
    );

    expect(exitingHtml).toContain('data-boot-phase="exiting"');
    expect(exitingHtml).toContain('aria-hidden="true"');
    expect(exitingHtml).toContain('aria-busy="false"');
    expect(exitingHtml).toContain("pointer-events-none");

    for (const Component of [GalleryLoading, ScheduleLoading, AnnouncementsLoading]) {
      const routeHtml = renderToStaticMarkup(createElement(Component));
      expect(routeHtml).toContain('data-route-loading-screen="true"');
      expect(routeHtml).toContain('src="/branding/cms-logo-animated.svg"');
      expect(routeHtml).toContain('class="magnificat-boot-progress');
    }

    expect(BOOT_SEEN_STORAGE_KEY).toBe("magnificate:boot-seen");
    expect(BOOT_FAILSAFE_TIMEOUT_MS).toBeGreaterThanOrEqual(3000);
    expect(BOOT_FAILSAFE_TIMEOUT_MS).toBeLessThanOrEqual(10000);

    expect(shouldRenderBootScreenForPath("/")).toBe(true);
    expect(shouldRenderBootScreenForPath("/events")).toBe(true);
    expect(shouldRenderBootScreenForPath("/events/starlight")).toBe(true);
    expect(shouldRenderBootScreenForPath("/gallery")).toBe(true);
    expect(shouldRenderBootScreenForPath("/admin")).toBe(false);
    expect(shouldRenderBootScreenForPath("/admin/events")).toBe(false);
    expect(shouldRenderBootScreenForPath("/member")).toBe(false);
    expect(shouldRenderBootScreenForPath("/login")).toBe(false);
    expect(shouldRenderBootScreenForPath("/account")).toBe(false);
    expect(shouldRenderBootScreenForPath("/invite")).toBe(false);
  });

  it("integrates pre-paint session guard in root layout and layered snowfall/reduced-motion rules in CSS", () => {
    const layoutSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/layout.tsx"),
      "utf8"
    );
    const cssSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8"
    );

    expect(layoutSource).toContain("<InitialBootScreen />");
    expect(layoutSource).toContain("magnificate:boot-seen");
    expect(layoutSource).toContain("dataset.bootSeen='1'");
    expect(layoutSource).toContain("suppressHydrationWarning");

    expect(cssSource).toContain(
      'body:has([data-initial-boot-screen="true"][data-boot-phase="active"])'
    );
    expect(cssSource).toContain(
      'body:has([data-route-loading-screen="true"][data-boot-phase="active"])'
    );
    expect(cssSource).toContain("z-index: 45;");
    expect(cssSource).toContain(
      'html[data-boot-seen="1"] [data-initial-boot-screen="true"]'
    );
    expect(cssSource).toContain("progress.magnificat-boot-progress");
    expect(cssSource).toContain("magnificat-ribbon-shimmer");
    expect(cssSource).toContain("@media (prefers-reduced-motion: reduce)");
    expect(cssSource).toContain("@media (forced-colors: active)");
  });
});
