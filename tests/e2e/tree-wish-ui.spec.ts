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

test.describe("Magnificat Tree Feature — Phase 4 UI, Draft Isolation, 2D Fallback, Moderation & Accessibility", () => {
  test("verifies Account A -> B shared-browser draft logout cleanup & isolation, failure preservation, 2D fallback keyboard/focus, Axe a11y, and admin moderation", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(240_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };

    // Use distinct member fixtures across desktop and mobile runs against the shared E2E DB
    const memberEmail = isMobile
      ? "comm.b.e2e@college.edu"
      : "comm.a.e2e@college.edu";
    const uniqueTag = `${isMobile ? "mobile" : "desktop"}-${Date.now()}`;
    const accountADraftMessage = `Account A private draft (${uniqueTag})`;
    const accountADraftName = `Account A Draft Name (${uniqueTag})`;
    const wishMessage = `Peace and carols for Magnificat 2026 (${uniqueTag})`;
    const displayName = `Choir Member (${uniqueTag})`;
    const internalReason = `Internal moderation note (${uniqueTag})`;
    const unrelatedDraftKey = "magnificat:tree-wish-draft:v1:unrelated-other-user";
    const unrelatedDraftValue = JSON.stringify({
      ornamentType: "BELL",
      message: "Unrelated user draft that must remain untouched",
      displayName: "Unrelated User",
    });

    // 1. Admin ensures an organizing club exists and assigns memberEmail
    const adminCtx = await browser.newContext({ baseURL, viewport });
    const adminPage = await adminCtx.newPage();
    const adminErrors: string[] = [];
    adminPage.on("pageerror", (err) => adminErrors.push(err.message));

    try {
      await loginViaApi(adminPage, "admin.e2e@college.edu", "AdminPass2026!");

      const clubsRes = await adminPage.request.get("/api/admin/clubs");
      expect(clubsRes.status()).toBe(200);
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
            slug: `tree-org-${uniqueTag}`.toLowerCase(),
            name: `Tree Organizing Club ${uniqueTag}`,
            isOrganizingClub: true,
            isActive: true,
          },
        });
        expect(clubRes.status()).toBe(201);
        orgClubId = (await clubRes.json()).data.club.id as string;
      }

      const usersRes = await adminPage.request.get("/api/admin/users");
      expect(usersRes.status()).toBe(200);
      const users = (await usersRes.json()).data.users as Array<{
        id: string;
        email: string;
      }>;
      const adminUser = users.find((u) => u.email === "admin.e2e@college.edu");
      const memberUser = users.find((u) => u.email === memberEmail);
      expect(adminUser).toBeDefined();
      expect(memberUser).toBeDefined();

      const accountAId = adminUser!.id;
      const accountBId = memberUser!.id;
      const accountADraftKey = `magnificat:tree-wish-draft:v1:${accountAId}`;
      const accountBDraftKey = `magnificat:tree-wish-draft:v1:${accountBId}`;

      const memRes = await adminPage.request.post("/api/admin/clubs/memberships", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          clubId: orgClubId,
          userId: accountBId,
          memberType: "ORGANIZING_TEAM",
          isActive: true,
        },
      });
      expect(memRes.status()).toBe(200);

      // 2. Guest & ineligible student checks
      const guestCtx = await browser.newContext({ baseURL, viewport });
      const guestPage = await guestCtx.newPage();
      await guestPage.goto("/tree-wishes");
      await expect(guestPage).toHaveURL(/\/login\?next=(\/|%2F)tree-wishes/);
      await guestCtx.close();

      const studentCtx = await browser.newContext({ baseURL, viewport });
      const studentPage = await studentCtx.newPage();
      await loginViaApi(
        studentPage,
        "comm.student.e2e@college.edu",
        "MemberPass2026!"
      );
      await studentPage.goto("/tree-wishes");
      await expect(
        studentPage.getByRole("heading", { name: "Access denied" })
      ).toBeVisible();
      await studentCtx.close();

      // 3. Shared-Browser Account A -> Account B Draft Lifecycle & Isolation
      const sharedCtx = await browser.newContext({ baseURL, viewport });
      const sharedPage = await sharedCtx.newPage();
      const sharedErrors: string[] = [];
      sharedPage.on("pageerror", (err) => sharedErrors.push(err.message));

      try {
        // Step 3.1: Account A logs into shared browser context
        await loginViaApi(sharedPage, "admin.e2e@college.edu", "AdminPass2026!");
        await sharedPage.goto("/tree-wishes");

        // Seed an unrelated user's draft key to confirm logout only removes Account A's key
        await sharedPage.evaluate(
          ([k, v]) => window.localStorage.setItem(k!, v!),
          [unrelatedDraftKey, unrelatedDraftValue]
        );

        const composer = sharedPage.getByTestId("wish-composer-card");
        await expect(composer).toBeVisible();

        // Step 3.2: Account A creates a Tree Wish draft
        await composer.getByText("Gift", { exact: true }).click();
        await composer.getByLabel(/Your Wish Message/i).fill(accountADraftMessage);
        await composer.getByLabel(/Display Name/i).fill(accountADraftName);

        // Step 3.3: Verify Account A's user-specific localStorage key contains the draft
        const rawDraftA = await sharedPage.evaluate(
          (k) => window.localStorage.getItem(k),
          accountADraftKey
        );
        expect(rawDraftA).not.toBeNull();
        expect(JSON.parse(rawDraftA!)).toEqual({
          ornamentType: "GIFT",
          message: accountADraftMessage,
          displayName: accountADraftName,
        });

        // Step 3.4: Account A logs out via the header Sign out button
        await sharedPage.getByRole("button", { name: "Sign out" }).click();
        await expect(sharedPage).toHaveURL(/\/login/);

        // Step 3.5: Verify Account A's draft key is removed, while unrelated key is untouched
        const afterLogoutA = await sharedPage.evaluate(
          (k) => window.localStorage.getItem(k),
          accountADraftKey
        );
        expect(afterLogoutA).toBeNull();
        const afterLogoutUnrelated = await sharedPage.evaluate(
          (k) => window.localStorage.getItem(k),
          unrelatedDraftKey
        );
        expect(afterLogoutUnrelated).toBe(unrelatedDraftValue);

        // Step 3.6: Account B logs in using the SAME browser context
        await loginViaApi(sharedPage, memberEmail, "MemberPass2026!");
        await sharedPage.goto("/tree-wishes");
        await expect(composer).toBeVisible();

        // Step 3.7: Verify Account B cannot see, read through UI, overwrite, or submit Account A's draft
        await expect(composer.getByLabel(/Your Wish Message/i)).toHaveValue("");
        await expect(composer.getByLabel(/Display Name/i)).toHaveValue("");
        await expect(sharedPage.locator("body")).not.toContainText(
          accountADraftMessage
        );

        // Step 3.8: Account B creates its own draft
        await composer.getByText("Star", { exact: true }).click();
        await composer.getByLabel(/Your Wish Message/i).fill(wishMessage);
        await composer.getByLabel(/Display Name/i).fill(displayName);
        await expect(composer.getByTestId("wish-live-preview")).toContainText(
          wishMessage
        );
        await expect(composer.getByTestId("wish-message-counter")).toContainText(
          `${wishMessage.length} / 500`
        );

        // Step 3.9: Verify Account B's draft is stored under Account B's key (and Account A's key remains null)
        const rawDraftB = await sharedPage.evaluate(
          (k) => window.localStorage.getItem(k),
          accountBDraftKey
        );
        expect(rawDraftB).not.toBeNull();
        expect(JSON.parse(rawDraftB!)).toEqual({
          ornamentType: "STAR",
          message: wishMessage,
          displayName,
        });
        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            accountADraftKey
          )
        ).toBeNull();

        // Step 3.10: Verify normal refresh persistence works for Account B
        await sharedPage.reload();
        await expect(composer.getByLabel(/Your Wish Message/i)).toHaveValue(
          wishMessage
        );
        await expect(composer.getByLabel(/Display Name/i)).toHaveValue(
          displayName
        );

        // Step 3.11: Validation failure preserves draft (missing confirmation checkbox)
        await composer
          .getByRole("button", { name: "Place Permanent Wish" })
          .click();
        await expect(sharedPage.getByTestId("wish-composer-error")).toContainText(
          "Please confirm that your wish and ornament placement are permanent"
        );
        await expect(composer.getByLabel(/Your Wish Message/i)).toHaveValue(
          wishMessage
        );
        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            accountBDraftKey
          )
        ).not.toBeNull();

        // Check permanent confirmation
        await composer.getByRole("checkbox").check();

        // Step 3.12: HTTP 500 failure preserves draft
        await sharedPage.route("**/api/tree-wishes", async (route) => {
          if (route.request().method() === "POST") {
            await route.fulfill({
              status: 500,
              contentType: "application/json",
              body: JSON.stringify({
                ok: false,
                error: {
                  code: "INTERNAL_ERROR",
                  message: "Simulated server failure",
                },
              }),
            });
          } else {
            await route.continue();
          }
        });

        await composer
          .getByRole("button", { name: "Place Permanent Wish" })
          .click();
        await expect(sharedPage.getByTestId("wish-composer-error")).toContainText(
          "Simulated server failure"
        );
        await expect(composer.getByLabel(/Your Wish Message/i)).toHaveValue(
          wishMessage
        );
        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            accountBDraftKey
          )
        ).not.toBeNull();

        // Step 3.13: Network failure preserves draft
        await sharedPage.unroute("**/api/tree-wishes");
        await sharedPage.route("**/api/tree-wishes", async (route) => {
          if (route.request().method() === "POST") {
            await route.abort("failed");
          } else {
            await route.continue();
          }
        });

        await composer
          .getByRole("button", { name: "Place Permanent Wish" })
          .click();
        await expect(sharedPage.getByTestId("wish-composer-error")).toContainText(
          "Network error while submitting your wish"
        );
        await expect(composer.getByLabel(/Your Wish Message/i)).toHaveValue(
          wishMessage
        );
        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            accountBDraftKey
          )
        ).not.toBeNull();

        // Step 3.14: Confirmed HTTP 201 clears ONLY Account B's draft
        await sharedPage.unroute("**/api/tree-wishes");
        await composer
          .getByRole("button", { name: "Place Permanent Wish" })
          .click();

        const myCard = sharedPage.getByTestId("my-wish-status-card");
        await expect(myCard).toBeVisible();
        await expect(myCard.getByTestId("my-wish-moderation-badge")).toHaveText(
          "Published on Tree"
        );

        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            accountBDraftKey
          )
        ).toBeNull();
        expect(
          await sharedPage.evaluate(
            (k) => window.localStorage.getItem(k),
            unrelatedDraftKey
          )
        ).toBe(unrelatedDraftValue);

        // Extract wishId and slotIndex from /api/tree-wishes/my
        const myStatusRes = await sharedPage.request.get("/api/tree-wishes/my");
        const myStatusData = (await myStatusRes.json()).data as {
          wish: { id: string; slotIndex: number };
        };
        const wishId = myStatusData.wish.id;
        const originalSlot = myStatusData.wish.slotIndex;

        // Verify 2D fallback renders the wish at its exact slot, supports keyboard & focus restoration
        const tree2d = sharedPage.getByTestId("tree-fallback-2d");
        const ornamentBtn = tree2d.locator(
          `button[data-wish-id="${wishId}"][data-slot-index="${originalSlot}"]`
        );
        await expect(ornamentBtn).toBeVisible();

        await ornamentBtn.focus();
        await expect(ornamentBtn).toBeFocused();
        await sharedPage.keyboard.press("Enter");

        const dialog = tree2d.locator("dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(wishMessage);
        await sharedPage.keyboard.press("Escape");
        await expect(dialog).not.toBeVisible();
        await expect(ornamentBtn).toBeFocused();

        // Semantic List View check
        await tree2d.getByRole("button", { name: "Semantic List View" }).click();
        await expect(tree2d.getByTestId("tree-semantic-list")).toContainText(
          wishMessage
        );
        await tree2d.getByRole("button", { name: "2D Tree View" }).click();

        // Accessibility + responsive overflow check on /tree-wishes
        await assertCleanA11yAndLayout(sharedPage, sharedErrors);

        // 4. Admin moderation UI: failure handling, hide, member hidden-wish view, republish
        await adminPage.goto("/admin/tree-wishes");
        const wishRow = adminPage.getByTestId(`admin-tree-wish-${wishId}`);
        await expect(wishRow).toBeVisible();
        await expect(wishRow).toHaveAttribute(
          "data-slot-index",
          String(originalSlot)
        );

        await assertCleanA11yAndLayout(adminPage, adminErrors);

        // Failure handling: intercept PATCH with 500 -> status must stay PUBLISHED, no success banner
        await adminPage.route(
          `**/api/admin/tree-wishes/${wishId}`,
          async (route) => {
            if (route.request().method() === "PATCH") {
              await route.fulfill({
                status: 500,
                contentType: "application/json",
                body: JSON.stringify({
                  ok: false,
                  error: {
                    code: "INTERNAL_ERROR",
                    message: "Moderation network fault",
                  },
                }),
              });
            } else {
              await route.continue();
            }
          }
        );

        await wishRow
          .getByLabel(`Moderation reason for slot ${originalSlot}`)
          .fill(internalReason);
        await wishRow.getByRole("button", { name: "Hide from Tree" }).click();
        await expect(
          adminPage.getByTestId(`wish-moderation-error-${wishId}`)
        ).toContainText("Moderation network fault");
        await expect(
          adminPage.getByTestId(`wish-status-badge-${wishId}`)
        ).toHaveText("PUBLISHED");
        await expect(
          adminPage.getByTestId("admin-tree-moderation-success")
        ).toHaveCount(0);

        // Retry successfully
        await adminPage.unroute(`**/api/admin/tree-wishes/${wishId}`);
        await wishRow.getByRole("button", { name: "Hide from Tree" }).click();
        await expect(
          adminPage.getByTestId(`wish-status-badge-${wishId}`)
        ).toHaveText("HIDDEN_BY_MODERATOR");
        await expect(wishRow).toHaveAttribute(
          "data-slot-index",
          String(originalSlot)
        );

        // Member reloads /tree-wishes: sees HIDDEN_BY_MODERATOR badge, no moderationReason, and 2D tree hides ornament while keeping slot reserved
        await sharedPage.reload();
        await expect(
          sharedPage.getByTestId("my-wish-moderation-badge")
        ).toHaveText("Hidden by Moderator");
        await expect(
          sharedPage.getByTestId("my-wish-hidden-notice")
        ).toBeVisible();
        await expect(sharedPage.locator("body")).not.toContainText(
          internalReason
        );
        await expect(
          tree2d.locator(`button[data-wish-id="${wishId}"]`)
        ).toHaveCount(0);
        await expect(
          tree2d.locator(
            `[data-slot-index="${originalSlot}"][data-slot-state="reserved"]`
          )
        ).toHaveCount(1);

        // Admin republishes -> slot remains originalSlot and ornament returns to 2D tree
        const republishPage = await adminCtx.newPage();
        await republishPage.goto("/admin/tree-wishes");
        const republishRow = republishPage.getByTestId(
          `admin-tree-wish-${wishId}`
        );
        await expect(republishRow).toBeVisible();
        await Promise.all([
          republishPage.waitForResponse(
            (r) =>
              r.url().includes(`/api/admin/tree-wishes/${wishId}`) &&
              r.request().method() === "PATCH"
          ),
          republishRow.getByRole("button", { name: "Republish" }).click(),
        ]);
        await expect(
          republishPage.getByTestId(`wish-status-badge-${wishId}`)
        ).toHaveText("PUBLISHED");
        await expect(republishRow).toHaveAttribute(
          "data-slot-index",
          String(originalSlot)
        );
        await republishPage.close();

        await sharedPage.reload();
        await expect(
          sharedPage.getByTestId("my-wish-moderation-badge")
        ).toHaveText("Published on Tree");
        await expect(
          tree2d.locator(
            `button[data-wish-id="${wishId}"][data-slot-index="${originalSlot}"]`
          )
        ).toBeVisible();
      } finally {
        await sharedCtx.close();
      }
    } finally {
      await adminCtx.close();
    }
  });
});
