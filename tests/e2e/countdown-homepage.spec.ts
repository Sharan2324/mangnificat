import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(process.cwd(), "QA/evidence/countdown");

function writeScreenshot(filename: string, buffer: Buffer) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.writeFileSync(path.join(EVIDENCE_DIR, filename), buffer);
}

async function assertCleanAccessibilityAndLayout(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
}

async function updateFestivalSetting(
  adminCtx: import("@playwright/test").APIRequestContext,
  value: Record<string, unknown>
) {
  const res = await adminCtx.put("/api/admin/settings", {
    headers: { "X-Requested-With": "fetch" },
    data: {
      key: "event.festival_dates",
      category: "general",
      isPublic: true,
      description: "Official Magnificate Christmas 2026 event dates",
      value,
    },
  });
  expect(res.status()).toBe(200);
}

test.describe("Magnificat 2026 Public Homepage Countdown", () => {
  test("verifies IST timezone accuracy, live ticking, zero->LIVE state replacement, invalid config fallback, reduced motion & responsive screenshots", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    const adminCtx = await browser.newContext({ baseURL });
    try {
      const loginRes = await adminCtx.request.post("/api/auth/login", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          email: "admin.e2e@college.edu",
          password: "AdminPass2026!",
        },
      });
      expect(loginRes.status()).toBe(200);

      // 1. Default baseline homepage visit from non-IST browser timezone (America/New_York)
      const guestCtx = await browser.newContext({
        baseURL,
        viewport,
        locale: "en-US",
        timezoneId: "America/New_York",
      });
      const guestPage = await guestCtx.newPage();
      const guestErrors: string[] = [];
      guestPage.on("pageerror", (err) => guestErrors.push(err.message));

      try {
        await guestPage.goto("/");
        await expect(
          guestPage.locator('[data-initial-boot-screen="true"]')
        ).toBeHidden({ timeout: 5_000 });

        const countdown = guestPage.locator(
          '[aria-labelledby="festival-countdown-heading"]'
        );
        await expect(countdown).toBeVisible();
        await expect(countdown).toContainText("Magnificat 2026");
        await expect(countdown).toContainText("Dec 1–12");
        await expect(countdown).toContainText("Asia/Kolkata (IST)");
        await expect(countdown).toContainText("Days");
        await expect(countdown).toContainText("Hours");
        await expect(countdown).toContainText("Minutes");
        await expect(countdown).toContainText("Seconds");

        // Confirm single global snowfall & zero second snowfall layer
        await expect(
          guestPage.locator('[data-snowfall-layer="true"]')
        ).toHaveCount(1);

        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);

        // Capture desktop and mobile baseline screenshots (plus tablet check on desktop project)
        writeScreenshot(
          isMobile ? "countdown-mobile.png" : "countdown-desktop.png",
          await guestPage.screenshot({ fullPage: false })
        );

        if (!isMobile) {
          await guestPage.setViewportSize({ width: 768, height: 1024 });
          await assertCleanAccessibilityAndLayout(guestPage, guestErrors);
          writeScreenshot(
            "countdown-tablet.png",
            await guestPage.screenshot({ fullPage: false })
          );
          await guestPage.setViewportSize({ width: 1280, height: 800 });
        }

        // 2. Configurable opening timestamp (+7 seconds) -> live ticking -> seamless replacement at zero (no redirect)
        const targetUtc = new Date(Date.now() + 7_000);
        const istOffsetIso = new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
          .format(targetUtc)
          .replace(" ", "T");

        await updateFestivalSetting(adminCtx.request, {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: `${istOffsetIso}+05:30`,
          liveHeadline: "Magnificat 2026 Opening Gala Is Live!",
        });

        await guestPage.reload();
        await expect(countdown).toHaveAttribute("data-config-status", "CONFIRMED");
        await expect(countdown).toHaveAttribute("data-countdown-phase", "BEFORE");
        await expect(countdown).toContainText("Configured Opening:");

        // Wait cleanly for real live tick to reach zero & transition to LIVE without page reload or redirect
        const liveState = guestPage.getByTestId("countdown-live-state");
        await expect(liveState).toBeVisible({ timeout: 15_000 });
        await expect(liveState).toContainText(
          "Magnificat 2026 Opening Gala Is Live!"
        );
        await expect(guestPage).toHaveURL(/\/$/);
        await expect(countdown.locator("dl")).toHaveCount(0);

        if (!isMobile) {
          writeScreenshot(
            "countdown-live-desktop.png",
            await guestPage.screenshot({ fullPage: false })
          );
        }

        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);

        // Refresh while LIVE confirms persisted LIVE state accurately across reloads
        await guestPage.reload();
        await expect(liveState).toBeVisible();
        await expect(countdown.locator("dl")).toHaveCount(0);

        // 3. Invalid configuration gracefully renders confirmation-pending fallback without NaN/crash
        await updateFestivalSetting(adminCtx.request, {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: "not-a-valid-date",
        });

        await guestPage.reload();
        const unavailableState = guestPage.getByTestId("countdown-unavailable-state");
        await expect(unavailableState).toBeVisible();
        await expect(unavailableState).toContainText("Awaiting Schedule Confirmation");
        await expect(countdown).not.toContainText("NaN");
        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);
      } finally {
        await guestPage.close();
        await guestCtx.close();
      }

      // Restore clean default baseline before reduced-motion check and sibling suites
      await updateFestivalSetting(adminCtx.request, {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
      });

      // 4. Reduced motion disables countdown decorative motion and preserves accessibility
      const reducedCtx = await browser.newContext({
        baseURL,
        viewport,
        reducedMotion: "reduce",
      });
      const reducedPage = await reducedCtx.newPage();
      const reducedErrors: string[] = [];
      reducedPage.on("pageerror", (err) => reducedErrors.push(err.message));

      try {
        await reducedPage.goto("/");
        const countdown = reducedPage.locator(
          '[aria-labelledby="festival-countdown-heading"]'
        );
        await expect(countdown).toBeVisible();
        await expect(countdown).toHaveAttribute("data-animations-enabled", "false");

        const animNames = await reducedPage.evaluate(() => {
          const star = document.querySelector<HTMLElement>(
            ".magnificat-countdown-star"
          );
          const reveal = document.querySelector<HTMLElement>(
            ".magnificat-countdown-reveal"
          );
          return {
            starAnim: star ? getComputedStyle(star).animationName : "",
            revealAnim: reveal ? getComputedStyle(reveal).animationName : "",
          };
        });
        expect(animNames.starAnim).toBe("none");
        expect(animNames.revealAnim).toBe("none");
        await assertCleanAccessibilityAndLayout(reducedPage, reducedErrors);
      } finally {
        await reducedPage.close();
        await reducedCtx.close();
      }
    } finally {
      await updateFestivalSetting(adminCtx.request, {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
      }).catch(() => undefined);
      await adminCtx.close();
    }
  });
});
