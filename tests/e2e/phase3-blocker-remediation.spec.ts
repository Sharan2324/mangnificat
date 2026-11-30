import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";

async function assertCleanPage(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);
}

async function openYorkContext(browser: Browser, testInfo: TestInfo) {
  const isMobile = testInfo.project.name.includes("mobile");
  const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
  // Explicit en-US / America/New_York context to force worst-case hydration mismatch if any .toLocaleString remains
  const context = await browser.newContext({
    baseURL,
    locale: "en-US",
    timezoneId: "America/New_York",
    viewport: isMobile ? { width: 412, height: 915 } : { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  return { context, page, pageErrors, baseURL, isMobile };
}

async function acceptInvitationUser(
  browser: Browser,
  baseURL: string,
  email: string,
  name: string,
  password: string,
  adminPage: Page
) {
  const delRes = await (
    await adminPage.request.get(`/api/test/invitations?email=${encodeURIComponent(email)}`)
  ).json();
  const token = new URL(
    `${baseURL}${delRes.data.deliveries[0].acceptPath as string}`
  ).searchParams.get("token")!;
  const c = await browser.newContext({ baseURL });
  try {
    const r = await c.request.post("/api/auth/invitations/accept", {
      headers: { "X-Requested-With": "fetch" },
      data: { token, name, password },
    });
    expect(r.status()).toBe(201);
    return (await r.json()).data.user.id as string;
  } finally {
    await c.close();
  }
}

test.describe("Phase 3 Blocker Remediation — Security, Hydration, Skip-Link & Admin CRUD E2E", () => {
  test("verifies open-redirect protection, branding, skip-link a11y, en-US hydration timestamps, and Events/Schedule/Participation/Letters CRUD", async ({
    browser,
  }, testInfo) => {
    const { context, page, pageErrors, baseURL, isMobile } = await openYorkContext(
      browser,
      testInfo
    );
    const uniqueSuffix = `${isMobile ? "rem1-m" : "rem1-d"}-${Date.now()}`;

    try {
      // 1. MAG-P1-DEF-008 & MAG-P2-DEF-009: Header branding + Skip-link landmark & keyboard activation
      await page.goto("/");
      await expect(page.locator("header")).toContainText("Magnificat 2026");
      await expect(page.locator("header")).toContainText("Christmas Festival");
      await expect(page.locator("header")).not.toContainText("Phase 1");
      await expect(page.locator("header")).not.toContainText("Magnificate Foundation");
      await expect(page.locator("header")).not.toContainText("Magnificate");

      await page.keyboard.press("Tab");
      const skipLink = page.getByRole("link", { name: "Skip to main content" });
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page.locator("#main-content")).toBeFocused();
      await assertCleanPage(page, pageErrors);

      // 2. MAG-P1-DEF-001: Open redirect attempts (/login?next=/\evil.com) must land safely on same-origin /admin
      await page.goto("/login?next=%2F%5Cevil.com");
      await page.getByLabel("Email address").fill("admin.e2e@college.edu");
      await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
      await page.getByRole("button", { name: "Sign in" }).click();

      await expect(page).toHaveURL(/http:\/\/127\.0\.0\.1:\d+\/admin$/);
      await assertCleanPage(page, pageErrors);

      // 3. Seed organizing club + coordinator + student + letter + event + checked-in reg + participation + IST boundary schedule
      const clubRes = await page.request.post("/api/admin/clubs", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: `rem-org-${uniqueSuffix}`.toLowerCase(),
          name: `Remediation Org Club ${uniqueSuffix}`,
          isOrganizingClub: true,
          isActive: true,
        },
      });
      expect(clubRes.status()).toBe(201);
      const clubId = (await clubRes.json()).data.club.id as string;

      const memEmail = `rem.mem.${uniqueSuffix}@college.edu`;
      const stuEmail = `rem.stu.${uniqueSuffix}@college.edu`;

      expect(
        (
          await page.request.post("/api/admin/invitations", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              email: memEmail,
              inviteeName: "Rem Coordinator",
              roleKey: "CLUB_MEMBER",
              clubId,
              clubMemberType: "ORGANIZING_TEAM",
              intendedResponsibilities: ["Stage Audio"],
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
              inviteeName: "Rem Student",
              studentIdentifier: `REM-${uniqueSuffix}`,
              roleKey: "STUDENT",
            },
          })
        ).status()
      ).toBe(201);

      const memberUserId = await acceptInvitationUser(
        browser,
        baseURL,
        memEmail,
        "Rem Coordinator",
        "RemCoord2026!",
        page
      );
      const studentUserId = await acceptInvitationUser(
        browser,
        baseURL,
        stuEmail,
        "Rem Student",
        "RemStud2026!",
        page
      );

      // Student submits a letter so Letters Moderation table has a seeded row and Delete target
      const stuCtx = await browser.newContext({ baseURL });
      try {
        expect(
          (
            await stuCtx.request.post("/api/auth/login", {
              headers: { "X-Requested-With": "fetch" },
              data: { email: stuEmail, password: "RemStud2026!" },
            })
          ).status()
        ).toBe(200);
        expect(
          (
            await stuCtx.request.post("/api/letters", {
              headers: { "X-Requested-With": "fetch" },
              data: {
                recipientLabel: `Letter Recipient ${uniqueSuffix}`,
                title: "Winter Song",
                body: "Thank you for making Christmas 2026 memorable across campus.",
              },
            })
          ).status()
        ).toBe(201);
      } finally {
        await stuCtx.close();
      }

      const evRes = await page.request.post("/api/admin/events", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: `rem-ev-${uniqueSuffix}`.toLowerCase(),
          title: `Rem Choir ${uniqueSuffix}`,
          description: "Hydration and CRUD verification event.",
          startsAt: "2026-12-06T18:00:00+05:30",
          endsAt: "2026-12-06T20:00:00+05:30",
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
        },
      });
      expect(evRes.status()).toBe(201);
      const evId = (await evRes.json()).data.event.id as string;

      expect(
        (
          await page.request.post(`/api/admin/events/${evId}/assignments`, {
            headers: { "X-Requested-With": "fetch" },
            data: {
              userId: memberUserId,
              responsibility: "Stage Lead",
              canManageEvent: true,
              canManageRegistrations: true,
              canTrackParticipation: true,
            },
          })
        ).status()
      ).toBe(200);

      // Register student + check-in so Registrations page has checkedInAt timestamp row
      const stuRegCtx = await browser.newContext({ baseURL });
      let regId = "";
      try {
        await stuRegCtx.request.post("/api/auth/login", {
          headers: { "X-Requested-With": "fetch" },
          data: { email: stuEmail, password: "RemStud2026!" },
        });
        const regRes = await stuRegCtx.request.post(`/api/events/${evId}/register`, {
          headers: { "X-Requested-With": "fetch" },
          data: {},
        });
        expect(regRes.status()).toBe(201);
        regId = (await regRes.json()).data.registration.id as string;
      } finally {
        await stuRegCtx.close();
      }

      expect(
        (
          await page.request.patch("/api/admin/registrations", {
            headers: { "X-Requested-With": "fetch" },
            data: { registrationId: regId, checkedIn: true },
          })
        ).status()
      ).toBe(200);

      expect(
        (
          await page.request.post("/api/admin/participation", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              userId: studentUserId,
              eventId: evId,
              activityType: `act-${uniqueSuffix}`,
              status: "ATTENDED",
              points: 10,
            },
          })
        ).status()
      ).toBe(201);

      // Seed IST boundary schedule slot: 2026-11-30T18:30:00Z === 2026-12-01 00:00 IST
      expect(
        (
          await page.request.post("/api/admin/schedule", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              dayDate: "2026-11-30T18:30:00.000Z",
              startTime: "08:00",
              endTime: "09:00",
              title: `Boundary Dawn ${uniqueSuffix}`,
              venue: `Lawn ${uniqueSuffix}`,
              isPublished: true,
            },
          })
        ).status()
      ).toBe(201);

      // 4. Verify MAG-P2-DEF-002 (0 hydration errors across timestamp views under en-US + New York TZ) & interactive CRUD
      await page.goto("/admin");
      await expect(page.locator("table")).toContainText("IST");
      await assertCleanPage(page, pageErrors);

      await page.goto("/admin/audit-logs");
      await expect(page.locator("table")).toContainText("IST");
      await assertCleanPage(page, pageErrors);

      await page.goto("/admin/registrations");
      await expect(page.locator("table")).toContainText("Checked in");
      await expect(page.locator("table")).toContainText("IST");
      await assertCleanPage(page, pageErrors);

      // Schedule IST boundary renders as 2026-12-01 (not 2026-11-30)
      await page.goto("/admin/schedule");
      await expect(page.locator("table")).toContainText(`Boundary Dawn ${uniqueSuffix}`);
      await expect(page.locator("table")).toContainText("2026-12-01");
      await assertCleanPage(page, pageErrors);

      // Events: coordinator table & ConfirmDialog removal
      await page.goto("/admin/events");
      await assertCleanPage(page, pageErrors);
      await page.getByLabel("Event", { exact: true }).selectOption(evId);
      await expect(page.getByText("Configured Coordinators (1)")).toBeVisible();
      await expect(page.getByText("Stage Lead")).toBeVisible();
      await page
        .getByRole("table", { name: "Assigned Coordinators for Selected Event" })
        .getByRole("button", { name: "Remove" })
        .click();
      const removeCoordDialog = page.getByRole("dialog", { name: "Remove event coordinator?" });
      await expect(removeCoordDialog).toBeVisible();
      await removeCoordDialog.getByRole("button", { name: "Remove coordinator" }).click();
      await expect(page.getByRole("status")).toContainText("Removed coordinator");
      await assertCleanPage(page, pageErrors);

      // Participation: Edit button updates points inline
      await page.goto("/admin/participation");
      await assertCleanPage(page, pageErrors);
      const partRow = page.locator("tr", { hasText: `act-${uniqueSuffix}` });
      await partRow.getByRole("button", { name: "Edit" }).click();
      await page.getByLabel("Points", { exact: true }).fill("35");
      await page.getByRole("button", { name: "Update entry" }).click();
      await expect(page.getByRole("status")).toContainText("Participation record updated.");
      await expect(page.locator("tr", { hasText: `act-${uniqueSuffix}` })).toContainText("35 pts");
      await assertCleanPage(page, pageErrors);

      // Letters: Delete with ConfirmDialog
      await page.goto("/admin/letters");
      await assertCleanPage(page, pageErrors);
      const letterArticle = page.locator("article", {
        hasText: `Letter Recipient ${uniqueSuffix}`,
      });
      await letterArticle.getByRole("button", { name: "Delete" }).click();
      const delLetterDialog = page.getByRole("dialog", { name: "Delete Unsent Letter?" });
      await expect(delLetterDialog).toBeVisible();
      await delLetterDialog.getByRole("button", { name: "Delete letter" }).click();
      await expect(page.getByRole("status")).toContainText("Unsent letter deleted.");
      await expect(
        page.locator("article", { hasText: `Letter Recipient ${uniqueSuffix}` })
      ).toHaveCount(0);
      await assertCleanPage(page, pageErrors);
    } finally {
      await context.close();
    }
  });

  test("verifies inline invite refresh, club responsibility ConfirmDialog, and Treasure Hunt & Clue editing", async ({
    browser,
  }, testInfo) => {
    const { context, page, pageErrors, baseURL, isMobile } = await openYorkContext(
      browser,
      testInfo
    );
    const uniqueSuffix = `${isMobile ? "rem2-m" : "rem2-d"}-${Date.now()}`;

    try {
      await page.goto("/login");
      await page.getByLabel("Email address").fill("admin.e2e@college.edu");
      await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/http:\/\/127\.0\.0\.1:\d+\/admin$/);

      const clubRes = await page.request.post("/api/admin/clubs", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: `rem-org-${uniqueSuffix}`.toLowerCase(),
          name: `Remediation Org Club ${uniqueSuffix}`,
          isOrganizingClub: true,
          isActive: true,
        },
      });
      expect(clubRes.status()).toBe(201);
      const clubId = (await clubRes.json()).data.club.id as string;

      const memEmail = `rem.mem.${uniqueSuffix}@college.edu`;
      expect(
        (
          await page.request.post("/api/admin/invitations", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              email: memEmail,
              inviteeName: "Rem Resp Member",
              roleKey: "CLUB_MEMBER",
              clubId,
              clubMemberType: "ORGANIZING_TEAM",
              intendedResponsibilities: [`Stage Audio ${uniqueSuffix}`],
            },
          })
        ).status()
      ).toBe(201);

      await acceptInvitationUser(
        browser,
        baseURL,
        memEmail,
        "Rem Resp Member",
        "RemCoord2026!",
        page
      );

      // Seed Treasure Hunt + Clue
      const huntId = (
        await (
          await page.request.post("/api/admin/treasure-hunt", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              slug: `rem-hunt-${uniqueSuffix}`.toLowerCase(),
              title: `Rem Hunt ${uniqueSuffix}`,
              description: "Edit verification hunt.",
              isActive: true,
            },
          })
        ).json()
      ).data.hunt.id as string;
      expect(
        (
          await page.request.post(`/api/admin/treasure-hunt/${huntId}/clues`, {
            headers: { "X-Requested-With": "fetch" },
            data: {
              orderIndex: 1,
              title: `First Clue ${uniqueSuffix}`,
              prompt: "Walk to the Chapel bell.",
              clueType: "TEXT_CODE",
              answer: "CHAPEL-1",
              points: 20,
            },
          })
        ).status()
      ).toBe(201);

      // Students: Inline invite immediately refreshes Issued Onboarding Invitations table
      await page.goto("/admin/students");
      await assertCleanPage(page, pageErrors);
      const inlineEmail = `inline.${uniqueSuffix}@college.edu`;
      await page.getByLabel("Invitee email").fill(inlineEmail);
      await page.getByRole("button", { name: "Issue invitation" }).click();
      await expect(page.getByRole("status")).toContainText(inlineEmail);
      await expect(
        page.getByRole("table", { name: /Issued Onboarding Invitations/i })
      ).toContainText(inlineEmail);

      // Club Members: Responsibility deletion requires ConfirmDialog
      await page.goto("/admin/club-members");
      await assertCleanPage(page, pageErrors);
      const respBtn = page.getByRole("button", {
        name: new RegExp(`Remove responsibility Stage Audio ${uniqueSuffix}`, "i"),
      });
      await respBtn.click();
      const respDialog = page.getByRole("dialog", { name: "Remove member responsibility?" });
      await expect(respDialog).toBeVisible();
      await respDialog.getByRole("button", { name: "Cancel" }).click();
      await expect(respBtn).toBeVisible();
      await respBtn.click();
      await respDialog.getByRole("button", { name: "Remove responsibility" }).click();
      await expect(page.getByRole("status")).toContainText("Responsibility removed.");
      await expect(respBtn).toHaveCount(0);

      // Treasure Hunt: Edit Hunt & Edit Clue
      await page.goto("/admin/treasure-hunt");
      await assertCleanPage(page, pageErrors);
      const huntRow = page.locator("tr", { hasText: `Rem Hunt ${uniqueSuffix}` });
      await huntRow.getByRole("button", { name: "Edit" }).click();
      const updatedHuntTitle = `Rem Hunt Edited ${uniqueSuffix}`;
      await page.getByLabel("Hunt title").fill(updatedHuntTitle);
      await page.getByRole("button", { name: "Update hunt" }).click();
      await expect(page.getByRole("status")).toContainText(updatedHuntTitle);

      await page
        .locator("tr", { hasText: updatedHuntTitle })
        .getByRole("button", { name: "Clues & Scores" })
        .click();
      const clueRow = page.locator("tr", { hasText: `First Clue ${uniqueSuffix}` });
      await clueRow.getByRole("button", { name: "Edit" }).click();
      const updatedClueTitle = `First Clue Edited ${uniqueSuffix}`;
      await page.getByLabel("Clue title").fill(updatedClueTitle);
      await page.getByLabel("Points", { exact: true }).fill("45");
      await page.getByRole("button", { name: "Update clue" }).click();
      await expect(page.getByRole("status")).toContainText("Updated Treasure Hunt clue.");
      const cluesTable = page.getByRole("table", { name: /Configured Clues/i });
      await expect(cluesTable).toContainText(updatedClueTitle);
      await expect(cluesTable).toContainText("45 pts");
      await assertCleanPage(page, pageErrors);
    } finally {
      await context.close();
    }
  });
});
