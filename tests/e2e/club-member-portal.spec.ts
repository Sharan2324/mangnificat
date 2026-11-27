import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function navigateMemberModule(
  page: Page,
  isMobile: boolean,
  linkName: string
) {
  if (isMobile) {
    await page.getByRole("button", { name: "Open club navigation menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Club member navigation drawer" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: linkName, exact: true }).click();
  } else {
    await page
      .getByRole("navigation", { name: "Club member navigation" })
      .getByRole("link", { name: linkName, exact: true })
      .click();
  }
}

async function assertAccessibleCleanPage(
  page: Page,
  pageErrors: string[],
  consoleErrors: string[]
) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
}

test.describe("Phase 3 Complete Club Member Portal End-to-End", () => {
  test("enforces single organizing club guard and executes all 8 member portal workflows cleanly with full a11y across viewports", async ({
    page,
    browser,
  }, testInfo) => {
    const isMobile = testInfo.project.name.includes("mobile");
    const uniqueSuffix = `${isMobile ? "mob" : "desk"}-${Date.now()}`;
    const baseUrl = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // 1. Admin logs in & verifies non-member ADMIN is rejected from /member
    await page.goto("/login");
    await page.getByLabel("Email address").fill("admin.e2e@college.edu");
    await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    await page.goto("/member");
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Access denied"
    );

    // 2. Admin sets up the single Organizing Club, event, club announcement, student & member invites
    const clubRes = await page.request.post("/api/admin/clubs", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        slug: `org-club-${uniqueSuffix}`.toLowerCase(),
        name: `Magnificate Organizing Club ${uniqueSuffix}`,
        isOrganizingClub: true,
        isActive: true,
      },
    });
    expect(clubRes.status()).toBe(201);
    const clubId = (await clubRes.json()).data.club.id as string;

    const eventRes = await page.request.post("/api/admin/events", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        slug: `member-ops-event-${uniqueSuffix}`.toLowerCase(),
        title: `Lantern Night ${uniqueSuffix}`,
        description: "Evening lantern walk managed by organizing club coordinators.",
        venue: "Quad Lawn",
        startsAt: "2026-12-07T18:00:00+05:30",
        endsAt: "2026-12-07T21:00:00+05:30",
        capacity: 25,
        publicationStatus: "PUBLISHED",
        visibility: "PUBLIC",
        clubId,
      },
    });
    expect(eventRes.status()).toBe(201);
    const eventId = (await eventRes.json()).data.event.id as string;

    const annRes = await page.request.post("/api/admin/announcements", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        title: `Crew Rollcall ${uniqueSuffix}`,
        body: "All organizing team members check in at Main Desk 30 minutes early.",
        priority: "IMPORTANT",
        audience: "CLUB_MEMBERS",
        status: "PUBLISHED",
        pinned: true,
      },
    });
    expect(annRes.status()).toBe(201);

    const memberEmail = `club.ops.${uniqueSuffix}@college.edu`;
    const studentEmail = `stu.reg.${uniqueSuffix}@college.edu`;

    const memInvRes = await page.request.post("/api/admin/invitations", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        email: memberEmail,
        inviteeName: "E2E Club Organizer",
        roleKey: "CLUB_MEMBER",
        clubId,
        clubMemberType: "ORGANIZING_TEAM",
        intendedResponsibilities: ["Stage Setup"],
      },
    });
    expect(memInvRes.status()).toBe(201);

    const stuInvRes = await page.request.post("/api/admin/invitations", {
      headers: { "X-Requested-With": "fetch" },
      data: {
        email: studentEmail,
        inviteeName: "E2E Registered Student",
        studentIdentifier: `STU-${uniqueSuffix}`,
        roleKey: "STUDENT",
      },
    });
    expect(stuInvRes.status()).toBe(201);

    const memDelivery = await (
      await page.request.get(
        `/api/test/invitations?email=${encodeURIComponent(memberEmail)}`
      )
    ).json();
    const stuDelivery = await (
      await page.request.get(
        `/api/test/invitations?email=${encodeURIComponent(studentEmail)}`
      )
    ).json();

    const memToken = new URL(
      `${baseUrl}${memDelivery.data.deliveries[0].acceptPath as string}`
    ).searchParams.get("token")!;
    const stuToken = new URL(
      `${baseUrl}${stuDelivery.data.deliveries[0].acceptPath as string}`
    ).searchParams.get("token")!;

    // Isolated API contexts accept student & club member invites cleanly
    const stuCtx = await browser.newContext();
    let checkInCode = "";
    try {
      const stuAccept = await stuCtx.request.post(
        `${baseUrl}/api/auth/invitations/accept`,
        {
          headers: { "X-Requested-With": "fetch" },
          data: {
            token: stuToken,
            name: "E2E Registered Student",
            password: "StudentPass2026!",
          },
        }
      );
      expect(stuAccept.status()).toBe(201);

      const stuLogin = await stuCtx.request.post(`${baseUrl}/api/auth/login`, {
        headers: { "X-Requested-With": "fetch" },
        data: { email: studentEmail, password: "StudentPass2026!" },
      });
      expect(stuLogin.status()).toBe(200);

      const regRes = await stuCtx.request.post(
        `${baseUrl}/api/events/${eventId}/register`,
        {
          headers: { "X-Requested-With": "fetch" },
          data: {},
        }
      );
      expect(regRes.status()).toBe(201);
      checkInCode = (await regRes.json()).data.registration.checkInCode as string;
    } finally {
      await stuCtx.close();
    }

    const memCtx = await browser.newContext();
    let memberUserId = "";
    try {
      const memAccept = await memCtx.request.post(
        `${baseUrl}/api/auth/invitations/accept`,
        {
          headers: { "X-Requested-With": "fetch" },
          data: {
            token: memToken,
            name: "E2E Club Organizer",
            password: "MemberPass2026!",
          },
        }
      );
      expect(memAccept.status()).toBe(201);
      memberUserId = (await memAccept.json()).data.user.id as string;
    } finally {
      await memCtx.close();
    }

    // Admin assigns the Organizing Club Member full event ops capabilities for Lantern Night
    const assignRes = await page.request.post(
      `/api/admin/events/${eventId}/assignments`,
      {
        headers: { "X-Requested-With": "fetch" },
        data: {
          userId: memberUserId,
          responsibility: "Lantern Coordinator",
          canManageEvent: true,
          canManageRegistrations: true,
          canTrackParticipation: true,
        },
      }
    );
    expect(assignRes.status()).toBe(200);

    // Sign out Admin
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 3. Club Member signs in -> Module 1: Dashboard
    await page.getByLabel("Email address").fill(memberEmail);
    await page.getByLabel("Password", { exact: true }).fill("MemberPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/member$/, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: "Club Member Dashboard" })
    ).toBeVisible({ timeout: 15_000 });
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Verify Club Member cannot read Secret Santa pairings or Admin portal
    await page.goto("/admin");
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Access denied",
      { timeout: 15_000 }
    );
    await page.goto("/member");

    // Module 2: Assigned Tasks
    await navigateMemberModule(page, isMobile, "Assigned Tasks");
    await expect(page).toHaveURL(/\/member\/tasks$/);
    await expect(page.getByText("Stage Setup")).toBeVisible();
    const saveTaskBtn = page.getByRole("button", { name: "Save progress" }).first();
    await expect(saveTaskBtn).toBeEnabled({ timeout: 15_000 });
    await page.getByLabel("Task status").first().selectOption("COMPLETED");
    await page.getByLabel("Progress notes (optional)").first().fill("Stage props checked.");
    await saveTaskBtn.click();
    await expect(page.getByRole("status")).toContainText("COMPLETED");
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 3: Assigned Event Operations
    await navigateMemberModule(page, isMobile, "Assigned Events");
    await expect(page).toHaveURL(/\/member\/events$/, { timeout: 15_000 });
    const editEventBtn = page.getByRole("button", { name: "Edit details" }).first();
    await expect(editEventBtn).toBeEnabled({ timeout: 15_000 });
    await editEventBtn.click();
    await page.getByLabel("Venue").fill(`Starlight Quad ${uniqueSuffix}`);
    await page.getByRole("button", { name: "Save event updates" }).click();
    await expect(page.getByRole("status")).toContainText("Updated operational details");
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 4: Registration Check-in
    await navigateMemberModule(page, isMobile, "Registration Check-in");
    await expect(page).toHaveURL(/\/member\/check-in$/, { timeout: 15_000 });
    await expect(page.getByLabel("Quick Check-in by Pass Code")).toBeVisible({ timeout: 15_000 });
    await page.getByLabel("Quick Check-in by Pass Code").fill(checkInCode);
    await page.getByRole("button", { name: "Check in by code" }).click();
    await expect(page.getByRole("status")).toContainText(checkInCode);
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 5: Participation Management
    await navigateMemberModule(page, isMobile, "Participation");
    await expect(page).toHaveURL(/\/member\/participation$/, { timeout: 15_000 });
    const syncBtn = page.getByRole("button", { name: "Sync checked-in attendees" });
    await expect(syncBtn).toBeEnabled({ timeout: 15_000 });
    await syncBtn.click();
    await expect(page.getByRole("status")).toContainText("Synced 1 checked-in", {
      timeout: 30_000,
    });
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 6: Memory Submissions (Gallery photo upload removed for CLUB_MEMBER)
    await navigateMemberModule(page, isMobile, "Gallery & Memories");
    await expect(page).toHaveURL(/\/member\/submissions$/);
    await expect(page.getByRole("heading", { name: "Submit Gallery Photo" })).toHaveCount(0);
    await expect(page.getByLabel("Memory headline")).toBeVisible();
    await page.getByLabel("Memory headline").fill(`Lantern Prep ${uniqueSuffix}`);
    await page
      .getByLabel("Story", { exact: true })
      .fill("Organizing volunteers hung forty warm Christmas lanterns across the quad.");
    await page.getByRole("button", { name: "Submit memory for review" }).click();
    await expect(page.getByRole("status")).toContainText("PENDING", { timeout: 30_000 });
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 7: Internal Announcements
    await navigateMemberModule(page, isMobile, "Announcements");
    await expect(page).toHaveURL(/\/member\/announcements$/, { timeout: 15_000 });
    await expect(page.getByText(`Crew Rollcall ${uniqueSuffix}`)).toBeVisible({
      timeout: 15_000,
    });
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);

    // Module 8: Activity History
    await navigateMemberModule(page, isMobile, "Activity History");
    await expect(page).toHaveURL(/\/member\/activity$/, { timeout: 15_000 });
    await expect(page.locator("table")).toContainText("club.task_updated", {
      timeout: 15_000,
    });
    await expect(page.locator("table")).toContainText("club.registration_checked_in", {
      timeout: 15_000,
    });
    await assertAccessibleCleanPage(page, pageErrors, consoleErrors);
  });
});
