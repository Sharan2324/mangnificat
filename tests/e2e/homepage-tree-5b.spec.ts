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

async function setTreeHeroMode(adminPage: Page, mode: "legacy" | "2d" | "3d") {
  const res = await adminPage.request.put("/api/admin/settings", {
    headers: { "X-Requested-With": "fetch" },
    data: {
      key: "site.tree_hero_mode",
      value: { mode },
      category: "site",
      isPublic: true,
      description: "Homepage Christmas tree display mode",
    },
  });
  expect(res.status()).toBe(200);
}

test.describe("Stage 5B-2 Milestone 4 — 3D Homepage Hardening, Fallbacks & Accessibility", () => {
  test("verifies legacy/2d chunk exclusion, 3d mount, all 6 view transitions, WebGL unavailable & context-loss fallbacks, dialog focus, reduced motion, Axe, and mobile", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(300_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    const memberEmail = isMobile
      ? "comm.b.e2e@college.edu"
      : "comm.a.e2e@college.edu";
    const uniqueTag = `m4-${isMobile ? "mobile" : "desktop"}-${Date.now()}`;
    const wishMessage = `Milestone 4 3D Christmas wish (${uniqueTag})`;

    const adminCtx = await browser.newContext({ baseURL, viewport });
    const adminPage = await adminCtx.newPage();

    try {
      await loginViaApi(adminPage, "admin.e2e@college.edu", "AdminPass2026!");

      // Ensure organizing club & member eligibility + submit 1 wish if needed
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
            slug: `m4-org-${uniqueTag}`.toLowerCase(),
            name: `Milestone 4 Org Club ${uniqueTag}`,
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
      const memberUser = users.find((u) => u.email === memberEmail);
      expect(memberUser).toBeDefined();

      await adminPage.request.post("/api/admin/clubs/memberships", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          clubId: orgClubId,
          userId: memberUser!.id,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
        },
      });

      const memberCtx = await browser.newContext({ baseURL, viewport });
      const memberPage = await memberCtx.newPage();
      try {
        await loginViaApi(memberPage, memberEmail, "MemberPass2026!");
        const myRes = await memberPage.request.get("/api/tree-wishes/my");
        const myJson = (await myRes.json()) as {
          data: { hasWish: boolean };
        };
        if (!myJson.data.hasWish) {
          const submitRes = await memberPage.request.post("/api/tree-wishes", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              ornamentType: "STAR",
              message: wishMessage,
              displayName: "M4 Tester",
            },
          });
          expect(submitRes.status()).toBe(201);
        }
      } finally {
        await memberCtx.close();
      }

      // 1. LEGACY MODE: no tree section, no Three.js chunk loaded
      await setTreeHeroMode(adminPage, "legacy");
      const legacyCtx = await browser.newContext({ baseURL, viewport });
      const legacyPage = await legacyCtx.newPage();
      const legacyErrors: string[] = [];
      const legacyScripts: string[] = [];
      legacyPage.on("pageerror", (e) => legacyErrors.push(e.message));
      legacyPage.on("response", (res) => {
        if (res.url().includes("/_next/static/") && res.url().endsWith(".js")) {
          legacyScripts.push(res.url());
        }
      });

      try {
        await legacyPage.goto("/");
        await expect(
          legacyPage.getByTestId("homepage-wish-tree-section")
        ).toHaveCount(0);
        expect(
          legacyScripts.some((u) => /three|HomepageTree3DCanvas/i.test(u))
        ).toBe(false);
        await assertCleanA11yAndLayout(legacyPage, legacyErrors);
      } finally {
        await legacyCtx.close();
      }

      // 2. 2D MODE: TreeFallback2D renders, zero Three.js chunks loaded
      await setTreeHeroMode(adminPage, "2d");
      const mode2dCtx = await browser.newContext({ baseURL, viewport });
      const mode2dPage = await mode2dCtx.newPage();
      const mode2dErrors: string[] = [];
      const mode2dScripts: string[] = [];
      mode2dPage.on("pageerror", (e) => mode2dErrors.push(e.message));
      mode2dPage.on("response", (res) => {
        if (res.url().includes("/_next/static/") && res.url().endsWith(".js")) {
          mode2dScripts.push(res.url());
        }
      });

      try {
        await mode2dPage.goto("/");
        await expect(mode2dPage.getByTestId("tree-fallback-2d")).toBeVisible();
        await expect(
          mode2dPage.getByTestId("homepage-tree-3d-canvas")
        ).toHaveCount(0);
        expect(
          mode2dScripts.some((u) => /three|HomepageTree3DCanvas/i.test(u))
        ).toBe(false);
        await assertCleanA11yAndLayout(mode2dPage, mode2dErrors);
      } finally {
        await mode2dCtx.close();
      }

      // 3. 3D MODE: 3D canvas mounts, all 6 transitions, dialog focus, corrupted localStorage, reduced motion, narrow mobile
      await setTreeHeroMode(adminPage, "3d");
      const mode3dCtx = await browser.newContext({ baseURL, viewport });
      const page3d = await mode3dCtx.newPage();
      const errors3d: string[] = [];
      page3d.on("pageerror", (e) => errors3d.push(e.message));

      try {
        // Seed corrupted localStorage before navigation -> safely ignored
        await page3d.addInitScript(() => {
          try {
            window.localStorage.setItem(
              "magnificat:tree-view-mode",
              "CORRUPTED_VALUE"
            );
          } catch {
            // ignore
          }
        });

        await page3d.goto("/");
        const switcher = page3d.getByTestId("homepage-tree-mode-switcher");
        await expect(switcher).toBeVisible();

        const btn3d = page3d.getByTestId("tree-mode-btn-3d");
        const btn2d = page3d.getByTestId("tree-mode-btn-2d");
        const btnList = page3d.getByTestId("tree-mode-btn-list");

        await expect(btn3d).toHaveAttribute("aria-pressed", "true");
        const canvasContainer = page3d.getByTestId("homepage-tree-3d-canvas");
        await expect(canvasContainer).toBeVisible();
        await expect(canvasContainer.locator("canvas")).toHaveCount(1);
        await assertCleanA11yAndLayout(page3d, errors3d);

        // Transition 1: 3D -> 2D (single switcher & single dialog instance in DOM)
        await btn2d.click();
        await expect(btn2d).toHaveAttribute("aria-pressed", "true");
        await expect(page3d.getByTestId("tree-fallback-2d")).toBeVisible();
        await expect(
          page3d.getByTestId("homepage-wish-tree-section").getByRole("group")
        ).toHaveCount(1);
        await expect(
          page3d.getByTestId("homepage-wish-tree-section").locator("dialog")
        ).toHaveCount(1);
        await expect(
          page3d.getByTestId("homepage-tree-3d-canvas")
        ).toHaveCount(0);

        // Transition 2: 2D -> List
        await btnList.click();
        await expect(btnList).toHaveAttribute("aria-pressed", "true");
        const semanticList = page3d.getByTestId("homepage-tree-semantic-list");
        await expect(semanticList).toBeVisible();

        // Semantic List shared dialog + Escape focus restoration
        const readBtn = semanticList
          .getByRole("button", { name: "Read Wish" })
          .first();
        await readBtn.click();
        const dialog = page3d.getByTestId("homepage-wish-tree-section").locator("dialog");
        await expect(dialog).toBeVisible();
        const closeBtn = dialog.getByRole("button", { name: "Close" });
        await expect(closeBtn).toBeFocused();
        await page3d.keyboard.press("Escape");
        await expect(dialog).not.toBeVisible();
        await expect(readBtn).toBeFocused();
        await assertCleanA11yAndLayout(page3d, errors3d);

        // Transition 3: List -> 3D
        await btn3d.click();
        await expect(btn3d).toHaveAttribute("aria-pressed", "true");
        await expect(canvasContainer.locator("canvas")).toHaveCount(1);

        // Transition 4: 3D -> List
        await btnList.click();
        await expect(semanticList).toBeVisible();

        // Transition 5: List -> 2D
        await btn2d.click();
        await expect(page3d.getByTestId("tree-fallback-2d")).toBeVisible();

        // Transition 6: 2D -> 3D
        await btn3d.click();
        await expect(canvasContainer.locator("canvas")).toHaveCount(1);
        await expect(canvasContainer).toHaveAttribute(
          "data-webgl-ready",
          "true"
        );

        // WebGL context loss -> automatic 2D fallback & 3D disabled (no retry loop)
        await canvasContainer.locator("canvas").evaluate((canvasEl) => {
          canvasEl.dispatchEvent(
            new Event("webglcontextlost", { cancelable: true })
          );
        });
        await expect(
          page3d.getByTestId("homepage-tree-2d-fallback-notice")
        ).toBeVisible();
        await expect(page3d.getByTestId("tree-fallback-2d")).toBeVisible();
        await expect(btn3d).toBeDisabled();
        expect(errors3d).toEqual([]);

        // Reduced motion check
        await page3d.emulateMedia({ reducedMotion: "reduce" });
        await btnList.click();
        await expect(semanticList).toBeVisible();
        await assertCleanA11yAndLayout(page3d, errors3d);

        // Narrow mobile viewport check (360x740)
        if (isMobile) {
          await page3d.setViewportSize({ width: 360, height: 740 });
          await assertCleanA11yAndLayout(page3d, errors3d);
        }
      } finally {
        await mode3dCtx.close();
      }

      // 4. WebGL UNAVAILABLE simulation -> automatic 2D fallback, 3D disabled, List still usable
      const noWebglCtx = await browser.newContext({ baseURL, viewport });
      const noWebglPage = await noWebglCtx.newPage();
      const noWebglErrors: string[] = [];
      noWebglPage.on("pageerror", (e) => noWebglErrors.push(e.message));
      await noWebglPage.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = (() =>
          null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
      });

      try {
        await noWebglPage.goto("/");
        await expect(
          noWebglPage.getByTestId("homepage-tree-2d-fallback-notice")
        ).toBeVisible();
        await expect(
          noWebglPage.getByTestId("tree-fallback-2d")
        ).toBeVisible();
        await expect(
          noWebglPage.getByTestId("homepage-tree-3d-canvas")
        ).toHaveCount(0);
        await expect(noWebglPage.getByTestId("tree-mode-btn-3d")).toBeDisabled();
        await noWebglPage.getByTestId("tree-mode-btn-list").click();
        await expect(
          noWebglPage.getByTestId("homepage-tree-semantic-list")
        ).toBeVisible();
        await assertCleanA11yAndLayout(noWebglPage, noWebglErrors);
      } finally {
        await noWebglCtx.close();
      }
    } finally {
      await setTreeHeroMode(adminPage, "legacy");
      await adminCtx.close();
    }
  });
});
