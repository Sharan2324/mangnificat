import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "QA",
  "evidence",
  "boot-up-screen"
);

function flushScreenshots(pending: Map<string, Buffer>) {
  if (pending.size === 0) return;
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  for (const [filename, buf] of pending.entries()) {
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), buf);
  }
}

async function waitForCmsSvgLoaded(page: Page, selector: string) {
  await page.waitForFunction((sel) => {
    const img = document.querySelector<HTMLImageElement>(sel);
    return img !== null && img.complete && img.naturalWidth > 0;
  }, selector);
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });
}

test.describe("Christmas Boot-Up / Initial Loading Screen", () => {
  test("displays immediately on first open with animated CMS SVG & snowfall layering, disappears when ready, and never replays on internal navigation", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    const pendingScreenshots = new Map<string, Buffer>();
    const context = await browser.newContext({ baseURL, viewport });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Hold client JS bundles temporarily on first open so we verify the SSR pre-hydration
    // boot-up frame directly (CSS + animated CMS SVG load immediately; JS readiness follows).
    const pendingRoutes: Route[] = [];
    let interceptionActive = true;

    const releaseHydration = async () => {
      interceptionActive = false;
      await page.unroute("**/_next/static/**/*.js*").catch(() => {});
      await Promise.allSettled(
        pendingRoutes.splice(0).map((route) => route.continue().catch(() => {}))
      );
    };

    await page.route("**/_next/static/**/*.js*", async (route: Route) => {
      if (!interceptionActive) {
        await route.continue().catch(() => {});
        return;
      }
      pendingRoutes.push(route);
    });

    try {
      await page.goto("/", { waitUntil: "commit" });

      const bootScreen = page.locator('[data-initial-boot-screen="true"]');
      await expect(bootScreen).toBeVisible();
      await expect(bootScreen).toHaveAttribute("role", "status");
      await expect(bootScreen).toHaveAttribute("aria-busy", "true");
      await expect(bootScreen).toContainText("Magnificat 2026");
      await expect(bootScreen).toContainText("Letters from Christmas");
      await expect(bootScreen).toContainText(
        "Preparing your Christmas journey..."
      );
      await expect(
        bootScreen.locator("progress.magnificat-boot-progress")
      ).toBeVisible();

      const logoSelector =
        '[data-initial-boot-screen="true"] img[src="/branding/cms-logo-animated.svg"]';
      await waitForCmsSvgLoaded(page, logoSelector);

      // Verify CMS SVG natural dimensions, proper snowfall layering (backdrop z-40 < snow z-45 < card z-50),
      // full occlusion of underlying header/main elements, and zero horizontal overflow
      const bootMetrics = await page.evaluate((sel) => {
        const root = document.querySelector<HTMLElement>(
          '[data-initial-boot-screen="true"]'
        );
        const img = document.querySelector<HTMLImageElement>(sel);
        const backdrop = document.querySelector<HTMLElement>(
          '[data-initial-boot-screen="true"] .magnificat-loader-surface'
        );
        const cardContainer = backdrop?.nextElementSibling as HTMLElement | null;
        const snow = document.querySelector<HTMLElement>(
          '[data-snowfall-layer="true"]'
        );
        const headerTarget = document.querySelector<HTMLElement>("header nav a");
        const mainTarget = document.querySelector<HTMLElement>("main a[href], main button");
        const hitHeader = headerTarget
          ? (() => {
              const r = headerTarget.getBoundingClientRect();
              return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            })()
          : null;
        const hitMain = mainTarget
          ? (() => {
              const r = mainTarget.getBoundingClientRect();
              return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            })()
          : null;
        return {
          naturalWidth: img?.naturalWidth ?? 0,
          naturalHeight: img?.naturalHeight ?? 0,
          backdropZ: backdrop ? Number(getComputedStyle(backdrop).zIndex) || 0 : 0,
          snowZ: snow ? Number(getComputedStyle(snow).zIndex) || 0 : 0,
          cardZ: cardContainer
            ? Number(getComputedStyle(cardContainer).zIndex) || 0
            : 0,
          occludesHeader: Boolean(root && hitHeader && root.contains(hitHeader)),
          occludesMain: Boolean(root && hitMain && root.contains(hitMain)),
          snowDisplay: snow ? getComputedStyle(snow).display : "",
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
        };
      }, logoSelector);

      expect(bootMetrics.naturalWidth).toBe(426);
      expect(bootMetrics.naturalHeight).toBe(432);
      expect(bootMetrics.backdropZ).toBe(40);
      expect(bootMetrics.snowZ).toBe(45);
      expect(bootMetrics.cardZ).toBe(50);
      expect(bootMetrics.occludesHeader).toBe(true);
      expect(bootMetrics.occludesMain).toBe(true);
      expect(bootMetrics.snowDisplay).not.toBe("none");
      expect(bootMetrics.overflowX).toBe(false);

      // Capture responsive desktop & mobile screenshots while active
      pendingScreenshots.set(
        isMobile ? "boot-screen-mobile.png" : "boot-screen-desktop.png",
        await page.screenshot({ fullPage: false })
      );

      // Release hydration -> readiness completes and boot screen disappears naturally
      await releaseHydration();

      await expect(bootScreen).toBeHidden({ timeout: 10_000 });
      await expect(
        page.getByRole("heading", { name: /Santa's Christmas Journey/i })
      ).toBeVisible();

      // Confirm sessionStorage boot flag set & snow layer returned to ambient z-20
      const postBoot = await page.evaluate(() => ({
        bootSeen: window.sessionStorage.getItem("magnificate:boot-seen"),
        datasetBootSeen: document.documentElement.dataset.bootSeen,
        snowZ: Number(
          getComputedStyle(
            document.querySelector('[data-snowfall-layer="true"]')!
          ).zIndex
        ),
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      }));
      expect(postBoot.bootSeen).toBe("1");
      expect(postBoot.datasetBootSeen).toBe("1");
      expect(postBoot.snowZ).toBe(20);
      expect(postBoot.overflowX).toBe(false);

      const homeAxe = await new AxeBuilder({ page }).analyze();
      expect(homeAxe.violations).toEqual([]);

      // Normal internal navigation does NOT re-show boot screen
      await page.locator('header nav a[href="/events"]').click();
      await expect(page).toHaveURL(/\/events$/);
      await expect(bootScreen).toHaveCount(0);

      await page.locator('header nav a[href="/schedule"]').click();
      await expect(page).toHaveURL(/\/schedule$/);
      await expect(bootScreen).toHaveCount(0);

      // Even a full page reload within the same browser session suppresses boot flash pre-paint
      await page.reload();
      await expect(
        page.getByRole("heading", { name: /Festival Daily Schedule & Archive/i })
      ).toBeVisible();
      await expect(bootScreen).toHaveCount(0);
      expect(pageErrors).toEqual([]);

      flushScreenshots(pendingScreenshots);
    } finally {
      await releaseHydration();
      await page.close();
      await context.close();
    }
  });

  test("handles failed SVG fallback without blocking, respects prefers-reduced-motion, and preserves auth/portal flows", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    // 1. Unthrottled initial load disappears naturally without artificial delay
    const fastCtx = await browser.newContext({ baseURL, viewport });
    const fastPage = await fastCtx.newPage();
    try {
      await fastPage.goto("/");
      await expect(
        fastPage.getByRole("heading", { name: /Santa's Christmas Journey/i })
      ).toBeVisible();
      await expect(
        fastPage.locator('[data-initial-boot-screen="true"]')
      ).toBeHidden({ timeout: 5_000 });
      expect((await new AxeBuilder({ page: fastPage }).analyze()).violations).toEqual([]);
    } finally {
      await fastPage.close();
      await fastCtx.close();
    }

    // 2. Failed CMS logo request renders accessible CMS 2026 fallback pre-hydration and never blocks website access
    const fallbackCtx = await browser.newContext({ baseURL, viewport });
    const fallbackPage = await fallbackCtx.newPage();
    try {
      await fallbackPage.route("**/branding/cms-logo-animated.svg", (route) =>
        route.fulfill({ status: 404, body: "Not found" })
      );

      await fallbackPage.goto("/schedule?__loadingPreview=1", {
        waitUntil: "commit",
      });
      const bootScreen = fallbackPage.locator('[data-initial-boot-screen="true"]');
      await expect(bootScreen).toBeVisible({ timeout: 10_000 });
      await expect(
        bootScreen.locator('[data-cms-logo-fallback="true"]')
      ).toBeVisible({ timeout: 10_000 });
      await expect(
        bootScreen.locator('[data-cms-logo-fallback="true"]')
      ).toContainText("CMS");

      await expect(bootScreen).toBeHidden({ timeout: 10_000 });
      await expect(
        fallbackPage.getByRole("heading", {
          name: /Festival Daily Schedule & Archive/i,
        })
      ).toBeVisible();
    } finally {
      await fallbackPage.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
      await fallbackPage.close();
      await fallbackCtx.close();
    }

    // 2. Reduced-motion mode disables decorative boot animations & preserves admin login navigation
    const reducedCtx = await browser.newContext({
      baseURL,
      viewport,
      reducedMotion: "reduce",
    });
    const reducedPage = await reducedCtx.newPage();
    const reducedRoutes: Route[] = [];
    let holdJs = true;
    const releaseJs = async () => {
      holdJs = false;
      await reducedPage.unroute("**/_next/static/**/*.js*").catch(() => {});
      await Promise.allSettled(
        reducedRoutes.splice(0).map((route) => route.continue().catch(() => {}))
      );
    };
    try {
      await reducedPage.route("**/_next/static/**/*.js*", async (route) => {
        if (!holdJs) {
          await route.continue().catch(() => {});
          return;
        }
        reducedRoutes.push(route);
      });

      await reducedPage.goto("/", { waitUntil: "commit" });
      const bootEl = reducedPage.locator('[data-initial-boot-screen="true"]');
      await expect(bootEl).toBeVisible();

      const reducedStyles = await reducedPage.evaluate(() => {
        const star = document.querySelector<HTMLElement>(
          '[data-initial-boot-screen="true"] .magnificat-star-twinkle'
        );
        const bar = document.querySelector<HTMLElement>(
          '[data-initial-boot-screen="true"] progress.magnificat-boot-progress'
        );
        const snow = document.querySelector<HTMLElement>(
          '[data-snowfall-layer="true"]'
        );
        return {
          starAnim: star ? getComputedStyle(star).animationName : "",
          barAnim: bar ? getComputedStyle(bar).animationName : "",
          snowDisplay: snow ? getComputedStyle(snow).display : "",
        };
      });
      expect(reducedStyles.starAnim).toBe("none");
      expect(reducedStyles.barAnim).toBe("none");
      expect(reducedStyles.snowDisplay).toBe("none");

      await releaseJs();
      await expect(bootEl).toBeHidden({ timeout: 10_000 });

      // Existing Admin sign-in & navigation flow stays unaffected
      await reducedPage.goto("/login");
      await reducedPage.getByLabel("Email address").fill("admin.e2e@college.edu");
      await reducedPage.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
      await reducedPage.getByRole("button", { name: "Sign in" }).click();
      await expect(reducedPage).toHaveURL(/\/admin$/);
      await expect(
        reducedPage.getByRole("heading", { name: "Admin Dashboard" })
      ).toBeVisible();
    } finally {
      await releaseJs();
      await reducedPage.close();
      await reducedCtx.close();
    }
  });
});
