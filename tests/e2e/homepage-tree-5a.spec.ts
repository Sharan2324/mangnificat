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

test.describe("Phase 5A — Homepage 2D Tree Wishes Integration", () => {
  test("verifies legacy hiding, 2d empty state, member CTA visibility, ornament interaction, hidden-wish exclusion, Axe a11y, and mobile layout", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(240_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    const memberEmail = isMobile
      ? "comm.b.e2e@college.edu"
      : "comm.a.e2e@college.edu";
    const uniqueTag = `${isMobile ? "mobile" : "desktop"}-${Date.now()}`;
    const wishMessage = `Homepage 2D Christmas wish (${uniqueTag})`;

    const adminCtx = await browser.newContext({ baseURL, viewport });
    const adminPage = await adminCtx.newPage();

    try {
      await loginViaApi(adminPage, "admin.e2e@college.edu", "AdminPass2026!");

      // Ensure organizing club & member assignment
      const clubsRes = await adminPage.request.get("/api/admin/clubs");
      const clubsJson = (await clubsRes.json()) as {
        data: { clubs: Array<{ id: string; isOrganizingClub: boolean; isActive: boolean }> };
      };
      let orgClubId = clubsJson.data.clubs.find(
        (c) => c.isOrganizingClub && c.isActive
      )?.id;

      if (!orgClubId) {
        const clubRes = await adminPage.request.post("/api/admin/clubs", {
          headers: { "X-Requested-With": "fetch" },
          data: {
            slug: `p5a-org-${uniqueTag}`.toLowerCase(),
            name: `Phase 5A Org Club ${uniqueTag}`,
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

      // 1. Default / legacy mode: homepage countdown intact, tree section hidden
      await setTreeHeroMode(adminPage, "legacy");
      const guestCtx = await browser.newContext({ baseURL, viewport });
      const guestPage = await guestCtx.newPage();
      const guestErrors: string[] = [];
      guestPage.on("pageerror", (err) => guestErrors.push(err.message));

      try {
        await guestPage.goto("/");
        await expect(
          guestPage.getByRole("heading", { name: /Santa's Christmas Journey/i })
        ).toBeVisible();
        await expect(
          guestPage.locator('[aria-labelledby="festival-countdown-heading"]')
        ).toBeVisible();
        await expect(
          guestPage.getByTestId("homepage-wish-tree-section")
        ).toHaveCount(0);

        // 2. Enable 2d mode -> empty state (on desktop first run) + no guest CTA
        await setTreeHeroMode(adminPage, "2d");
        await guestPage.reload();
        const section = guestPage.getByTestId("homepage-wish-tree-section");
        await expect(section).toBeVisible();
        await expect(
          guestPage.getByTestId("homepage-place-wish-cta")
        ).toHaveCount(0);
        if (!isMobile) {
          await expect(
            guestPage.getByTestId("homepage-wish-tree-empty")
          ).toBeVisible();
        }
        await assertCleanA11yAndLayout(guestPage, guestErrors);

        // 3. Eligible member sees Place Your Ornament CTA -> /tree-wishes
        const memberCtx = await browser.newContext({ baseURL, viewport });
        const memberPage = await memberCtx.newPage();
        const memberErrors: string[] = [];
        memberPage.on("pageerror", (err) => memberErrors.push(err.message));

        try {
          await loginViaApi(memberPage, memberEmail, "MemberPass2026!");
          await memberPage.goto("/");
          const cta = memberPage.getByTestId("homepage-place-wish-cta");
          await expect(cta).toBeVisible();
          await expect(cta).toHaveAttribute("href", "/tree-wishes");

          // Member places a wish via API
          const submitRes = await memberPage.request.post("/api/tree-wishes", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              ornamentType: "STAR",
              message: wishMessage,
              displayName: "Homepage Tester",
            },
          });
          expect(submitRes.status()).toBe(201);
          const wishData = (await submitRes.json()).data as {
            id: string;
            slotIndex: number;
          };

          // 4. Guest reloads / -> sees ornament, interacts via keyboard, inspects semantic list, 0 Axe violations
          await guestPage.reload();
          const tree2d = guestPage.getByTestId("tree-fallback-2d");
          const ornamentBtn = tree2d.locator(
            `button[data-wish-id="${wishData.id}"][data-slot-index="${wishData.slotIndex}"]`
          );
          await expect(ornamentBtn).toBeVisible();

          await ornamentBtn.focus();
          await expect(ornamentBtn).toBeFocused();
          await guestPage.keyboard.press("Enter");
          const dialog = tree2d.locator("dialog");
          await expect(dialog).toBeVisible();
          await expect(dialog).toContainText(wishMessage);
          await guestPage.keyboard.press("Escape");
          await expect(dialog).not.toBeVisible();
          await expect(ornamentBtn).toBeFocused();

          await tree2d.getByRole("button", { name: "Semantic List View" }).click();
          await expect(tree2d.getByTestId("tree-semantic-list")).toContainText(
            wishMessage
          );
          await tree2d.getByRole("button", { name: "2D Tree View" }).click();
          await assertCleanA11yAndLayout(guestPage, guestErrors);

          // 5. Admin hides wish -> guest reloads / -> hidden wish absent, slot reserved
          const hideRes = await adminPage.request.patch(
            `/api/admin/tree-wishes/${wishData.id}`,
            {
              headers: { "X-Requested-With": "fetch" },
              data: { moderationStatus: "HIDDEN_BY_MODERATOR" },
            }
          );
          expect(hideRes.status()).toBe(200);

          await guestPage.reload();
          await expect(
            tree2d.locator(`button[data-wish-id="${wishData.id}"]`)
          ).toHaveCount(0);
          await expect(
            tree2d.locator(
              `[data-slot-index="${wishData.slotIndex}"][data-slot-state="reserved"]`
            )
          ).toHaveCount(1);

          // 6. Setting 3d renders the Stage 5B-2 wish tree section
          await setTreeHeroMode(adminPage, "3d");
          await guestPage.reload();
          await expect(
            guestPage.getByTestId("homepage-wish-tree-section")
          ).toBeVisible();
        } finally {
          await memberCtx.close();
        }
      } finally {
        await guestCtx.close();
      }
    } finally {
      await setTreeHeroMode(adminPage, "legacy");
      await adminCtx.close();
    }
  });
});
