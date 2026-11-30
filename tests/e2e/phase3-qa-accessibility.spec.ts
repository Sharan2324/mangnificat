import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function assertCleanA11yAndLayout(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
}

test.describe("Phase 3 QA — Browser, Keyboard, Focus, Empty/Error States & Reduced Motion", () => {
  test("verifies permission-denied states, empty states, keyboard navigation, drawer focus restore, loading/error banners, reduced motion & a11y", async ({
    page,
    browser,
  }, testInfo) => {
    test.setTimeout(300_000);
    const isMobile = testInfo.project.name.includes("mobile");
    const uniqueSuffix = `${isMobile ? "mobqa" : "deskqa"}-${Date.now()}`;
    const baseUrl = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    await page.emulateMedia({ reducedMotion: "reduce" });

    // 1. Admin creates single organizing club and invites a clean VOLUNTEER member (0 event assignments, 1 task)
    await page.goto("/login");
    await page.getByLabel("Email address").fill("admin.e2e@college.edu");
    await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    const clubRes = await page.request.post("/api/admin/clubs", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        slug: `qa-org-${uniqueSuffix}`.toLowerCase(),
        name: `QA Organizing Club ${uniqueSuffix}`,
        isOrganizingClub: true,
        isActive: true,
      },
    });
    expect(clubRes.status()).toBe(201);
    const clubId = (await clubRes.json()).data.club.id as string;

    const volEmail = `qa.vol.${uniqueSuffix}@college.edu`;
    const stuEmail = `qa.stu.${uniqueSuffix}@college.edu`;

    expect(
      (
        await page.request.post("/api/admin/invitations", {
          headers: { "X-Requested-With": "fetch" },
          data: {
            email: volEmail,
            inviteeName: "QA Volunteer",
            roleKey: "CLUB_MEMBER",
            clubId,
            clubMemberType: "VOLUNTEER",
            intendedResponsibilities: ["Booth Hygiene"],
          },
        })
      ).status()
    ).toBe(201);

    expect(
      (
        await page.request.post("/api/admin/invitations", {
          headers: { "X-Requested-With": "fetch" },
          data: {
            email: stuEmail,
            inviteeName: "QA Student",
            studentIdentifier: `QAS-${uniqueSuffix}`,
            roleKey: "STUDENT",
          },
        })
      ).status()
    ).toBe(201);

    const volDelivery = await (
      await page.request.get(`/api/test/invitations?email=${encodeURIComponent(volEmail)}`)
    ).json();
    const stuDelivery = await (
      await page.request.get(`/api/test/invitations?email=${encodeURIComponent(stuEmail)}`)
    ).json();

    const volToken = new URL(
      `${baseUrl}${volDelivery.data.deliveries[0].acceptPath as string}`
    ).searchParams.get("token")!;
    const stuToken = new URL(
      `${baseUrl}${stuDelivery.data.deliveries[0].acceptPath as string}`
    ).searchParams.get("token")!;

    for (const [token, name, pass] of [
      [volToken, "QA Volunteer", "VolQaPass2026!"],
      [stuToken, "QA Student", "StuQaPass2026!"],
    ] as const) {
      const ctx = await browser.newContext();
      try {
        const acc = await ctx.request.post(`${baseUrl}/api/auth/invitations/accept`, {
          headers: { "X-Requested-With": "fetch" },
          data: { token, name, password: pass },
        });
        expect(acc.status()).toBe(201);
      } finally {
        await ctx.close();
      }
    }

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 2. Student denied at /member (permission-denied UI + clean layout)
    await page.getByLabel("Email address").fill(stuEmail);
    await page.getByLabel("Password", { exact: true }).fill("StuQaPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/member");
    await expect(page.locator("main").getByRole("alert")).toContainText("Access denied", {
      timeout: 15_000,
    });
    await assertCleanA11yAndLayout(page, pageErrors);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 3. Clean Volunteer signs in -> verify aria-current, empty states across pages, keyboard & dialog focus restore
    await page.getByLabel("Email address").fill(volEmail);
    await page.getByLabel("Password", { exact: true }).fill("VolQaPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/member$/, { timeout: 15_000 });
    await assertCleanA11yAndLayout(page, pageErrors);

    if (isMobile) {
      const menuBtn = page.getByRole("button", { name: "Open club navigation menu" });
      await expect(menuBtn).toHaveAttribute("data-hydrated", "true");
      await menuBtn.focus();
      await page.keyboard.press("Enter");
      const drawer = page.getByRole("dialog", { name: "Club member navigation drawer" });
      await expect(drawer).toBeVisible();
      const closeBtn = drawer.getByRole("button", { name: "Close club navigation menu" });
      await expect(closeBtn).toBeFocused();
      // Escape closes drawer and restores focus cleanly to Menu button
      await page.keyboard.press("Escape");
      await expect(drawer).not.toBeVisible();
      await expect(menuBtn).toBeFocused();
    } else {
      const dashLink = page
        .getByRole("navigation", { name: "Club member navigation" })
        .getByRole("link", { name: "Dashboard", exact: true });
      await expect(dashLink).toHaveAttribute("aria-current", "page");
    }

    // Visit every empty module for Volunteer and verify a11y + empty messages + no overflow
    const routesToInspect = [
      { path: "/member/events", text: "No events are currently assigned to you." },
      { path: "/member/check-in", text: "You have no events assigned with registration check-in permission" },
      { path: "/member/participation", text: "You have no events assigned with participation tracking capability." },
      { path: "/member/submissions", text: "No gallery submissions yet." },
      { path: "/member/announcements", text: "Internal Club Announcements" },
      { path: "/member/activity", text: "auth.login_success" },
    ] as const;

    for (const r of routesToInspect) {
      await page.goto(r.path);
      await expect(page.getByText(r.text)).toBeVisible({ timeout: 15_000 });
      await assertCleanA11yAndLayout(page, pageErrors);
    }

    // 4. Keyboard check & Loading + Error state verification on /member/tasks
    await page.goto("/member/tasks");
    await expect(page.getByText("Booth Hygiene")).toBeVisible({ timeout: 15_000 });
    const statusSelect = page.getByLabel("Task status").first();
    await expect(statusSelect).toHaveAccessibleName(/Task status/i);
    await expect(page.getByLabel("Progress notes (optional)").first()).toHaveAccessibleName(
      /Progress notes/i
    );

    // Simulate slow server failure -> verifies disabled "Saving..." loading state AND visible role="alert" error banner
    await page.route("**/api/club/tasks/*", async (route) => {
      await new Promise((r) => setTimeout(r, 600));
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "An unexpected internal error occurred",
          },
          requestId: "qa-req-err-1",
        }),
      });
    });

    await statusSelect.selectOption("IN_PROGRESS");
    await page.getByRole("button", { name: "Save progress" }).first().click();
    await expect(page.getByRole("button", { name: "Saving..." }).first()).toBeDisabled();
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "An unexpected internal error occurred",
      { timeout: 15_000 }
    );
    await page.unroute("**/api/club/tasks/*");
    await assertCleanA11yAndLayout(page, pageErrors);
  });
});
