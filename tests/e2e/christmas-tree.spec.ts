import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function assertCleanA11yAndLayout(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflowX).toBe(false);
  expect(pageErrors).toEqual([]);
}

async function loginViaApi(page: Page, email: string, password: string) {
  const res = await page.request.post("/api/auth/login", {
    headers: { "X-Requested-With": "fetch" },
    data: { email, password },
  });
  expect(res.status()).toBe(200);
}

test.describe("Milestone 8 — Dedicated /christmas-tree Experience", () => {
  test("renders standalone /christmas-tree independently of legacy homepage flag, supports 3D/2D/List, wish dialog, reduced-motion, WebGL fallback, and Axe across viewports", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(240_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1440, height: 900 };

    const memberEmail = isMobile
      ? "comm.b.e2e@college.edu"
      : "comm.a.e2e@college.edu";
    const wishMessage = `Milestone 8 dedicated tree wish (${isMobile ? "mobile" : "desktop"}-${Date.now()})`;

    // Seed 1 published wish via Admin + Member API without touching site.tree_hero_mode
    const adminCtx = await browser.newContext({ baseURL, viewport });
    const adminPage = await adminCtx.newPage();
    try {
      await loginViaApi(adminPage, "admin.e2e@college.edu", "AdminPass2026!");
      const clubsRes = await adminPage.request.get("/api/admin/clubs");
      const clubsJson = (await clubsRes.json()) as {
        data: {
          clubs: Array<{
            id: string;
            isOrganizingClub: boolean;
            isActive: boolean;
          }>;
        };
      };
      let orgClubId = clubsJson.data.clubs.find(
        (c) => c.isOrganizingClub && c.isActive
      )?.id;
      if (!orgClubId) {
        const clubRes = await adminPage.request.post("/api/admin/clubs", {
          headers: { "X-Requested-With": "fetch" },
          data: {
            slug: `m8-org-${Date.now()}`,
            name: "Milestone 8 Org Club",
            isOrganizingClub: true,
            isActive: true,
          },
        });
        expect(clubRes.status()).toBe(201);
        orgClubId = (await clubRes.json()).data.club.id as string;
      }

      const usersRes = await adminPage.request.get("/api/admin/users");
      const users = (await usersRes.json()).data.users as Array<{
        id: string;
        email: string;
      }>;
      const member = users.find((u) => u.email === memberEmail);
      expect(member).toBeDefined();

      await adminPage.request.post("/api/admin/clubs/memberships", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          clubId: orgClubId,
          userId: member!.id,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
        },
      });

      const memberCtx = await browser.newContext({ baseURL, viewport });
      const memberPage = await memberCtx.newPage();
      try {
        await loginViaApi(memberPage, memberEmail, "MemberPass2026!");
        const myRes = await memberPage.request.get("/api/tree-wishes/my");
        const myJson = (await myRes.json()) as { data: { hasWish: boolean } };
        if (!myJson.data.hasWish) {
          const createRes = await memberPage.request.post("/api/tree-wishes", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              ornamentType: isMobile ? "BELL" : "STAR",
              message: wishMessage,
              displayName: isMobile ? "Diya S." : "Aarav M.",
            },
          });
          expect(createRes.status()).toBe(201);
        }
      } finally {
        await memberCtx.close();
      }
    } finally {
      await adminCtx.close();
    }

    // 1. Verify homepage "/" remains in legacy mode with zero 3D chunks
    const homeCtx = await browser.newContext({ baseURL, viewport });
    const homePage = await homeCtx.newPage();
    const homeErrors: string[] = [];
    const homeScripts: string[] = [];
    homePage.on("pageerror", (e) => homeErrors.push(e.message));
    homePage.on("response", (res) => {
      if (res.url().includes("/_next/static/") && res.url().endsWith(".js")) {
        homeScripts.push(res.url());
      }
    });

    try {
      await homePage.goto("/");
      await expect(
        homePage.getByTestId("homepage-wish-tree-section")
      ).toHaveCount(0);
      expect(
        homeScripts.some((u) => /three|HomepageTree3DCanvas/i.test(u))
      ).toBe(false);

      // Navigate via primary header link to /christmas-tree
      const navLink = homePage
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "Christmas Tree" });
      await expect(navLink).toBeVisible();
      await navLink.click();
      await expect(homePage).toHaveURL(/\/christmas-tree$/);

      await expect(
        homePage.getByRole("heading", { level: 1, name: "Our Christmas Tree" })
      ).toBeVisible();

      // 3D canvas mounts cleanly
      const canvasWrap = homePage.getByTestId("homepage-tree-3d-canvas");
      await expect(canvasWrap).toBeVisible({ timeout: 20_000 });
      await expect(canvasWrap).toHaveAttribute("data-webgl-ready", "true", {
        timeout: 20_000,
      });

      await assertCleanA11yAndLayout(homePage, homeErrors);

      // Switch to 2D Tree & open wish detail dialog + Escape close
      await homePage.getByTestId("tree-mode-btn-2d").click();
      await expect(homePage.getByTestId("tree-fallback-2d")).toBeVisible();
      const firstPublished = homePage
        .locator('[data-slot-state="published"]')
        .first();
      await expect(firstPublished).toBeVisible();
      await firstPublished.click();

      const dialog = homePage.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await homePage.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      // Switch to Semantic List
      await homePage.getByTestId("tree-mode-btn-list").click();
      await expect(
        homePage.getByTestId("homepage-tree-semantic-list")
      ).toBeVisible();
      await assertCleanA11yAndLayout(homePage, homeErrors);
    } finally {
      await homeCtx.close();
    }

    // 2. Verify reduced-motion & narrow mobile (360x740) / 1280x800 desktop
    const narrowViewport = isMobile
      ? { width: 360, height: 740 }
      : { width: 1280, height: 800 };
    const rmCtx = await browser.newContext({
      baseURL,
      viewport: narrowViewport,
      reducedMotion: "reduce",
    });
    const rmPage = await rmCtx.newPage();
    const rmErrors: string[] = [];
    rmPage.on("pageerror", (e) => rmErrors.push(e.message));
    try {
      await rmPage.goto("/christmas-tree");
      const rmCanvas = rmPage.getByTestId("homepage-tree-3d-canvas");
      await expect(rmCanvas).toHaveAttribute("data-webgl-ready", "true", {
        timeout: 20_000,
      });
      await rmPage.waitForFunction(
        () => {
          const el = document.querySelector(
            '[data-testid="homepage-tree-3d-canvas"]'
          );
          return Number(el?.getAttribute("data-draw-calls") ?? "0") > 0;
        },
        { timeout: 20_000 }
      );
      const drawCalls = Number(
        (await rmCanvas.getAttribute("data-draw-calls")) ?? "0"
      );
      expect(drawCalls).toBeGreaterThan(0);
      expect(drawCalls).toBeLessThanOrEqual(45);
      await assertCleanA11yAndLayout(rmPage, rmErrors);
    } finally {
      await rmCtx.close();
    }

    // 3. Verify WebGL unavailable fallback on /christmas-tree
    const noGlCtx = await browser.newContext({ baseURL, viewport });
    await noGlCtx.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    });
    const noGlPage = await noGlCtx.newPage();
    const noGlErrors: string[] = [];
    noGlPage.on("pageerror", (e) => noGlErrors.push(e.message));
    try {
      await noGlPage.goto("/christmas-tree");
      await expect(
        noGlPage.getByTestId("homepage-tree-2d-fallback-notice")
      ).toBeVisible();
      await expect(noGlPage.getByTestId("tree-fallback-2d")).toBeVisible();
      await assertCleanA11yAndLayout(noGlPage, noGlErrors);
    } finally {
      await noGlCtx.close();
    }
  });
});
