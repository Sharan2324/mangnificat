import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function navigateAdminModule(
  page: Page,
  isMobile: boolean,
  linkName: string
) {
  if (isMobile) {
    await page.getByRole("button", { name: "Open admin navigation menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Admin navigation drawer" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: linkName, exact: true }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Admin navigation" })
      .getByRole("link", { name: linkName, exact: true })
      .click();
  }
}

async function assertAccessibleAndNoHorizontalOverflow(page: Page) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);
}

test.describe("Phase 2 Complete Admin Portal End-to-End", () => {
  test("admin navigates portal, manages events, schedule, secret santa, announcements, settings & audit logs with full a11y", async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const uniqueSuffix = `${isMobile ? "mob" : "desk"}-${Date.now()}`;
    const clubName = `Carol Guild ${uniqueSuffix}`;

    // 1. Admin login -> Dashboard
    await page.goto("/login");
    await page.getByLabel("Email address").fill("admin.e2e@college.edu");
    await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(
      page.getByRole("heading", { name: "Admin Dashboard" })
    ).toBeVisible();
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 2. Events module: create and publish an event
    await navigateAdminModule(page, isMobile, "Events");
    await expect(page).toHaveURL(/\/admin\/events$/);
    await expect(
      page.getByRole("heading", { name: "Event Management" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create event" })
    ).toBeEnabled();

    const eventTitle = `Starlight Choir ${uniqueSuffix}`;
    await page.getByLabel("Event title").fill(eventTitle);
    await page
      .getByLabel("URL slug (kebab-case)")
      .fill(`starlight-choir-${uniqueSuffix}`.toLowerCase());
    await page
      .getByLabel("Description")
      .fill("Festive candlelit collegiate choir concert for Magnificat 2026.");
    await page.getByLabel("Venue").fill("Main Auditorium");
    await page.getByLabel("Publication status").selectOption("PUBLISHED");
    await page.getByRole("button", { name: "Create event" }).click();

    await expect(page.getByRole("status")).toContainText(eventTitle);
    await expect(page.locator("table")).toContainText(eventTitle);
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 3. Daily Schedule module: create and publish a schedule slot
    await navigateAdminModule(page, isMobile, "Daily Schedule");
    await expect(page).toHaveURL(/\/admin\/schedule$/);
    await expect(
      page.getByRole("button", { name: "Add schedule slot" })
    ).toBeEnabled();

    const slotTitle = `Carol Rehearsal ${uniqueSuffix}`;
    await page.getByLabel("Slot title").fill(slotTitle);
    await page.getByLabel("Venue (optional)").fill(`Main Stage ${uniqueSuffix}`);
    await page.getByLabel("Publish this schedule slot immediately").check();
    await page.getByRole("button", { name: "Add schedule slot" }).click();

    await expect(page.getByRole("status")).toContainText(slotTitle);
    await expect(page.locator("table")).toContainText(slotTitle);
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 4. Create an organizing Club before creating club-specific Secret Santa
    await navigateAdminModule(page, isMobile, "Clubs & Members");
    await expect(page).toHaveURL(/\/admin\/club-members$/);
    await expect(
      page.getByRole("button", { name: "Create club" })
    ).toBeEnabled();
    await page.getByLabel("Club name").fill(clubName);
    await page
      .getByLabel("Slug (kebab-case)")
      .fill(`carol-guild-${uniqueSuffix}`.toLowerCase());
    await page.getByRole("button", { name: "Create club" }).click();
    await expect(page.getByRole("status")).toContainText(clubName);
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 5. Secret Santa module: active organizing club campaign
    await navigateAdminModule(page, isMobile, "Secret Santa");
    await expect(page).toHaveURL(/\/admin\/secret-santa$/);
    await expect(
      page.getByRole("button", { name: "Create campaign" })
    ).toBeEnabled();

    const santaTitle = `${clubName} Exchange 2026`;
    await page.getByLabel("Organizing club").selectOption({ label: clubName });
    await page.getByLabel("Year").fill("2026");
    await page.getByLabel("Campaign title").fill(santaTitle);
    await page.getByLabel("Budget guideline").fill("Max 500");
    await page.getByRole("button", { name: "Create campaign" }).click();

    await expect(page.getByRole("status")).toContainText(santaTitle);
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 5. Announcements module: publish notice
    await navigateAdminModule(page, isMobile, "Announcements");
    await expect(page).toHaveURL(/\/admin\/announcements$/);
    await expect(
      page.getByRole("button", { name: "Save announcement" })
    ).toBeEnabled();

    const noticeTitle = `Gates Open ${uniqueSuffix}`;
    await page.getByLabel("Headline").fill(noticeTitle);
    await page
      .getByLabel("Announcement message")
      .fill("Student gates open 30 minutes prior to the opening procession.");
    await page.getByRole("button", { name: "Save announcement" }).click();

    await expect(page.getByRole("status")).toContainText("Announcement saved");
    await expect(page.locator("table")).toContainText(noticeTitle);

    // 6. Platform Settings module: upsert a setting
    await navigateAdminModule(page, isMobile, "Platform Settings");
    await expect(page).toHaveURL(/\/admin\/settings$/);
    await expect(
      page.getByRole("button", { name: "Save setting" })
    ).toBeEnabled();

    await page
      .getByLabel("Setting key")
      .fill(`festival.banner_${isMobile ? "m" : "d"}`);
    await page.getByLabel("Category").fill("public");
    await page
      .getByLabel("JSON object value")
      .fill('{"headline": "Magnificat 2026"}');
    await page.getByRole("button", { name: "Save setting" }).click();

    await expect(page.getByRole("status")).toContainText("Saved setting");
    await assertAccessibleAndNoHorizontalOverflow(page);

    // 7. Audit Logs module: inspect recorded events
    await navigateAdminModule(page, isMobile, "Audit Logs");
    await expect(page).toHaveURL(/\/admin\/audit-logs$/);
    await expect(
      page.getByRole("heading", { name: "Activity & Security Audit Logs" })
    ).toBeVisible();
    await expect(page.locator("table")).toContainText("setting.upserted");
    await assertAccessibleAndNoHorizontalOverflow(page);
  });
});
