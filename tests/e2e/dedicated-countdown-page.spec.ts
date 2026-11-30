import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(process.cwd(), "QA/evidence/countdown-page");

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
      description: "Official Magnificat Christmas 2026 event dates",
      value,
    },
  });
  expect(res.status()).toBe(200);
}

test.describe("Magnificat 2026 Dedicated Countdown Page (/countdown)", () => {
  test("verifies public access, homepage consistency, responsive layout, motion pause, live->LIVE transition, fallback & reduced motion", async ({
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

      // Visit from non-IST timezone (America/New_York) to prove Asia/Kolkata invariance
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
        // 1. Read homepage countdown baseline values first for consistency check
        await guestPage.goto("/");
        await expect(
          guestPage.locator('[data-initial-boot-screen="true"]')
        ).toBeHidden({ timeout: 5_000 });

        const homeCountdown = guestPage.locator(
          '[aria-labelledby="festival-countdown-heading"]'
        );
        await expect(homeCountdown).toBeVisible();
        const homePhase = await homeCountdown.getAttribute("data-countdown-phase");
        const homeConfigStatus = await homeCountdown.getAttribute(
          "data-config-status"
        );
        const homeDays = (
          await homeCountdown.locator("dd").nth(0).innerText()
        ).trim();

        // Navigate via primary header link to /countdown
        await guestPage.locator('header nav a[href="/countdown"]').click();
        await expect(guestPage).toHaveURL(/\/countdown$/);

        const pageRoot = guestPage.getByTestId("dedicated-countdown-page");
        await expect(pageRoot).toBeVisible();
        await expect(
          guestPage.getByRole("heading", {
            level: 1,
            name: "Countdown to Magnificat 2026",
          })
        ).toBeVisible();

        // Exact consistency with homepage countdown
        const dedicatedCountdown = guestPage
          .getByTestId("dedicated-countdown-stage")
          .locator('[aria-labelledby="festival-countdown-heading"]');
        await expect(dedicatedCountdown).toBeVisible();
        expect(await dedicatedCountdown.getAttribute("data-countdown-phase")).toBe(
          homePhase
        );
        expect(await dedicatedCountdown.getAttribute("data-config-status")).toBe(
          homeConfigStatus
        );
        const dedicatedDays = (
          await dedicatedCountdown.locator("dd").nth(0).innerText()
        ).trim();
        expect(dedicatedDays).toBe(homeDays);

        // Single global snowfall layer only (no competing snow system)
        await expect(
          guestPage.locator('[data-snowfall-layer="true"]')
        ).toHaveCount(1);

        // 5 journey milestone cards and public CTAs only (no /community or /gallery links)
        const milestones = pageRoot.locator("ol > li");
        await expect(milestones).toHaveCount(5);
        await expect(
          pageRoot.locator('a[href="/community"], a[href="/gallery"]')
        ).toHaveCount(0);
        await expect(pageRoot.locator('a[href="/"]')).toBeVisible();
        await expect(pageRoot.locator('a[href="/events"]')).toBeVisible();
        await expect(pageRoot.locator('a[href="/schedule"]')).toBeVisible();
        await expect(pageRoot.locator('a[href="/announcements"]')).toBeVisible();

        // WCAG 2.2.2 scene motion toggle works cleanly
        const pauseBtn = guestPage.getByRole("button", {
          name: "Pause scene motion",
        });
        await pauseBtn.click();
        await expect(
          guestPage.getByRole("button", { name: "Play scene motion" })
        ).toBeVisible();
        await guestPage
          .getByRole("button", { name: "Play scene motion" })
          .click();
        await expect(pauseBtn).toBeVisible();

        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);

        writeScreenshot(
          isMobile ? "countdown-mobile.png" : "countdown-desktop.png",
          await guestPage.screenshot({ fullPage: true })
        );

        if (!isMobile) {
          await guestPage.setViewportSize({ width: 768, height: 1024 });
          await assertCleanAccessibilityAndLayout(guestPage, guestErrors);
          writeScreenshot(
            "countdown-tablet.png",
            await guestPage.screenshot({ fullPage: true })
          );
          await guestPage.setViewportSize({ width: 1280, height: 800 });
        }

        // 2. Configurable opening timestamp (+7 seconds) -> live ticking -> LIVE replacement without reload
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
        await expect(dedicatedCountdown).toHaveAttribute(
          "data-config-status",
          "CONFIRMED"
        );
        await expect(dedicatedCountdown).toHaveAttribute(
          "data-countdown-phase",
          "BEFORE"
        );

        const liveState = guestPage.getByTestId("countdown-live-state");
        await expect(liveState).toBeVisible({ timeout: 15_000 });
        await expect(liveState).toContainText(
          "Magnificat 2026 Opening Gala Is Live!"
        );
        await expect(guestPage).toHaveURL(/\/countdown$/);
        await expect(dedicatedCountdown.locator("dl")).toHaveCount(0);

        if (!isMobile) {
          writeScreenshot(
            "countdown-live-desktop.png",
            await guestPage.screenshot({ fullPage: true })
          );
        }

        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);

        // 3. Invalid config degrades cleanly to UNAVAILABLE without NaN
        await updateFestivalSetting(adminCtx.request, {
          startDate: "2026-12-01",
          endDate: "2026-12-12",
          openingAtIso: "bad-date",
        });

        await guestPage.reload();
        await expect(
          guestPage.getByTestId("countdown-unavailable-state")
        ).toBeVisible();
        await expect(pageRoot).not.toContainText("NaN");
        await assertCleanAccessibilityAndLayout(guestPage, guestErrors);

        // 4. CTA navigation checks
        await guestPage
          .getByRole("navigation", { name: "Countdown destinations" })
          .getByRole("link", { name: "Explore Events" })
          .click();
        await expect(guestPage).toHaveURL(/\/events$/);
      } finally {
        await guestPage.close();
        await guestCtx.close();
      }

      // Restore default configuration before reduced-motion check
      await updateFestivalSetting(adminCtx.request, {
        startDate: "2026-12-01",
        endDate: "2026-12-12",
      });

      // 5. Reduced motion honors prefers-reduced-motion: reduce
      const reducedCtx = await browser.newContext({
        baseURL,
        viewport,
        reducedMotion: "reduce",
      });
      const reducedPage = await reducedCtx.newPage();
      const reducedErrors: string[] = [];
      reducedPage.on("pageerror", (err) => reducedErrors.push(err.message));

      try {
        await reducedPage.goto("/countdown");
        const stage = reducedPage.getByTestId("dedicated-countdown-page");
        await expect(stage).toBeVisible();
        await expect(stage).toHaveAttribute("data-animations-enabled", "false");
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
