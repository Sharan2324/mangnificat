import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "QA",
  "evidence",
  "community-gallery-access"
);

function createTinyPngBuffer(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
}

async function assertCleanA11yAndLayout(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflowX).toBe(false);
  expect(pageErrors).toEqual([]);
}

function writeScreenshot(name: string, buf: Buffer) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.writeFileSync(path.join(EVIDENCE_DIR, name), buf);
}

test.describe("Club Members Only Community, Gallery Access, Likes, Reporting & Moderation", () => {
  test("verifies strict club-only access for Community and Gallery, like toggles, reporting, admin moderation & untouched public countdown", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const viewport = isMobile
      ? { width: 412, height: 915 }
      : { width: 1280, height: 800 };
    const unique = `${isMobile ? "m" : "d"}-${Date.now()}`;

    const memberAEmail = "comm.a.e2e@college.edu";
    const memberBEmail = "comm.b.e2e@college.edu";
    const studentEmail = "comm.student.e2e@college.edu";
    const unclubbedEmail = "comm.unclubbed.e2e@college.edu";

    let galleryAssetId = "";
    const galleryTitle = `Protected Tree Frame ${unique}`;
    const postTitle = `Carol Setup Update ${unique}`;
    const postBody = `Please bring acoustic cables and music stands by 4:30 PM (${unique}).`;
    const reportReason = `Needs moderator review due to duplicate scheduling details (${unique}).`;

    // 1. Admin creates club, members, student, unclubbed member, and a gallery item
    const adminCtx = await browser.newContext({ baseURL, viewport });
    const adminPage = await adminCtx.newPage();
    const adminErrors: string[] = [];
    adminPage.on("pageerror", (err) => adminErrors.push(err.message));

    try {
      expect(
        (
          await adminCtx.request.post("/api/auth/login", {
            headers: { "X-Requested-With": "fetch" },
            data: { email: "admin.e2e@college.edu", password: "AdminPass2026!" },
          })
        ).status()
      ).toBe(200);

      const clubRes = await adminCtx.request.post("/api/admin/clubs", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: `comm-club-${unique}`.toLowerCase(),
          name: `CMS Community Club ${unique}`,
          isOrganizingClub: true,
          isActive: true,
        },
      });
      expect(clubRes.status()).toBe(201);
      const clubId = (await clubRes.json()).data.club.id as string;

      const usersRes = await adminCtx.request.get("/api/admin/users");
      expect(usersRes.status()).toBe(200);
      const allUsers = (await usersRes.json()).data.users as Array<{
        id: string;
        email: string;
      }>;

      for (const email of [memberAEmail, memberBEmail]) {
        const target = allUsers.find((u) => u.email === email);
        if (!target) {
          throw new Error(`Expected seeded E2E fixture user ${email}`);
        }
        expect(
          (
            await adminCtx.request.post("/api/admin/clubs/memberships", {
              headers: { "X-Requested-With": "fetch" },
              data: {
                clubId,
                userId: target.id,
                memberType: "ORGANIZING_TEAM",
                isActive: true,
              },
            })
          ).status()
        ).toBe(200);
      }

      const uploadRes = await adminCtx.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `club-only-${unique}.png`,
            mimeType: "image/png",
            buffer: createTinyPngBuffer(),
          },
          altText: `Private club frame ${unique}`,
          isPublic: "true",
        },
      });
      expect(uploadRes.status()).toBe(201);
      galleryAssetId = (await uploadRes.json()).data.asset.id as string;

      expect(
        (
          await adminCtx.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: galleryTitle,
              mediaAssetId: galleryAssetId,
              moderationStatus: "APPROVED",
              isFeatured: true,
            },
          })
        ).status()
      ).toBe(201);

      // 2. Unauthenticated visitor checks: Countdown intact, Community/Gallery hidden & server-blocked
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
          guestPage.locator('header nav a[href="/community"]')
        ).toHaveCount(0);
        await expect(
          guestPage.locator('header nav a[href="/gallery"]')
        ).toHaveCount(0);
        await expect(guestPage.getByText(galleryTitle)).toHaveCount(0);
        await assertCleanA11yAndLayout(guestPage, guestErrors);

        // Server-side redirect from /community & /gallery
        await guestPage.goto("/community");
        await expect(guestPage).toHaveURL(/\/login\?next=(?:%2F|\/)community/);
        await guestPage.goto("/gallery");
        await expect(guestPage).toHaveURL(/\/login\?next=(?:%2F|\/)gallery/);

        // Direct API & image requests fail closed
        expect((await guestCtx.request.get("/api/community/posts")).status()).toBe(401);
        expect((await guestCtx.request.get("/api/gallery")).status()).toBe(401);
        expect((await guestCtx.request.get("/api/public/gallery")).status()).toBe(401);
        expect(
          (await guestCtx.request.get(`/api/media/${galleryAssetId}`)).status()
        ).toBe(403);
      } finally {
        await guestPage.close();
        await guestCtx.close();
      }

      // 3. Unauthorized authenticated users (STUDENT & unclubbed CLUB_MEMBER) are blocked
      for (const blockedEmail of [studentEmail, unclubbedEmail]) {
        const deniedCtx = await browser.newContext({ baseURL, viewport });
        const deniedPage = await deniedCtx.newPage();
        try {
          expect(
            (
              await deniedCtx.request.post("/api/auth/login", {
                headers: { "X-Requested-With": "fetch" },
                data: { email: blockedEmail, password: "MemberPass2026!" },
              })
            ).status()
          ).toBe(200);

          await deniedPage.goto("/community");
          await expect(deniedPage.getByRole("alert")).toContainText("Access denied");
          await deniedPage.goto("/gallery");
          await expect(deniedPage.getByRole("alert")).toContainText("Access denied");

          expect((await deniedCtx.request.get("/api/community/posts")).status()).toBe(403);
          expect((await deniedCtx.request.get("/api/gallery")).status()).toBe(403);
          expect(
            (await deniedCtx.request.get(`/api/media/${galleryAssetId}`)).status()
          ).toBe(403);
        } finally {
          await deniedPage.close();
          await deniedCtx.close();
        }
      }

      // 4. Club Member A posts on /community, views /gallery
      const memberACtx = await browser.newContext({ baseURL, viewport });
      const memberAPage = await memberACtx.newPage();
      const memberAErrors: string[] = [];
      memberAPage.on("pageerror", (err) => memberAErrors.push(err.message));

      try {
        expect(
          (
            await memberACtx.request.post("/api/auth/login", {
              headers: { "X-Requested-With": "fetch" },
              data: { email: memberAEmail, password: "MemberPass2026!" },
            })
          ).status()
        ).toBe(200);

        await memberAPage.goto("/community");
        await expect(
          memberAPage.locator('header nav a[href="/community"]')
        ).toBeVisible();
        await expect(
          memberAPage.locator('header nav a[href="/gallery"]')
        ).toBeVisible();
        await expect(memberAPage.locator("textarea#community-post-body")).toBeEnabled();

        await memberAPage.locator("input#community-post-title").fill(postTitle);
        await memberAPage.locator("input#community-post-tag").fill("Choir");
        await memberAPage.locator("textarea#community-post-body").fill(postBody);
        await memberAPage
          .getByRole("button", { name: "Publish Community Post" })
          .click();

        await expect(
          memberAPage.getByRole("heading", { name: postTitle })
        ).toBeVisible();
        await expect(memberAPage.getByText(postBody)).toBeVisible();
        await assertCleanA11yAndLayout(memberAPage, memberAErrors);

        if (!isMobile) {
          writeScreenshot(
            "01-club-community-desktop.png",
            await memberAPage.screenshot({ fullPage: true })
          );
        }

        // Gallery loads image cleanly for organizing club member
        await memberAPage.goto("/gallery");
        await expect(
          memberAPage.getByRole("heading", { name: /Magnificat Club Photo Gallery/i })
        ).toBeVisible();
        await expect(memberAPage.getByText(galleryTitle).first()).toBeVisible();
        expect(
          (await memberACtx.request.get(`/api/media/${galleryAssetId}`)).status()
        ).toBe(200);
      } finally {
        await memberAPage.close();
        await memberACtx.close();
      }

      // 5. Club Member B likes and reports the post
      const memberBCtx = await browser.newContext({ baseURL, viewport });
      const memberBPage = await memberBCtx.newPage();
      const memberBErrors: string[] = [];
      memberBPage.on("pageerror", (err) => memberBErrors.push(err.message));

      try {
        expect(
          (
            await memberBCtx.request.post("/api/auth/login", {
              headers: { "X-Requested-With": "fetch" },
              data: { email: memberBEmail, password: "MemberPass2026!" },
            })
          ).status()
        ).toBe(200);

        await memberBPage.goto("/community");
        const postHeading = memberBPage.getByRole("heading", { name: postTitle });
        await expect(postHeading).toBeVisible();

        const likeBtn = memberBPage.getByRole("button", {
          name: new RegExp(`^Like\\b.*${postTitle}`),
        });
        await expect(likeBtn).toHaveAttribute("aria-pressed", "false");
        await likeBtn.click();

        const likedBtn = memberBPage.getByRole("button", {
          name: new RegExp(`^Liked\\b.*${postTitle}`),
        });
        await expect(likedBtn).toHaveAttribute("aria-pressed", "true");
        await expect(likedBtn).toContainText("1");

        // Persists across reload
        await memberBPage.reload();
        await expect(
          memberBPage.getByRole("button", {
            name: new RegExp(`^Liked\\b.*${postTitle}`),
          })
        ).toHaveAttribute("aria-pressed", "true");

        // Open Report dialog & submit reason
        await memberBPage
          .getByRole("button", { name: new RegExp(`^Report\\b.*${postTitle}`) })
          .click();
        const dialog = memberBPage.locator("dialog[open]");
        await expect(dialog).toBeVisible();
        await dialog.locator("textarea[name='reason']").fill(reportReason);
        await dialog.getByRole("button", { name: "Submit Report" }).click();

        await expect(dialog).toBeHidden();
        await expect(memberBPage.getByText("Reported for review").first()).toBeVisible();
        await assertCleanA11yAndLayout(memberBPage, memberBErrors);

        if (isMobile) {
          writeScreenshot(
            "02-community-mobile-reported.png",
            await memberBPage.screenshot({ fullPage: true })
          );
        }
      } finally {
        await memberBPage.close();
        await memberBCtx.close();
      }

      // 6. Admin reviews reported post on /admin/community and deletes it
      await adminPage.goto("/admin/community");
      await expect(
        adminPage.getByRole("heading", { name: "Community Moderation" })
      ).toBeVisible();
      await expect(adminPage.getByText(postTitle)).toBeVisible();
      await expect(adminPage.getByText(reportReason)).toBeVisible();
      await assertCleanA11yAndLayout(adminPage, adminErrors);

      if (!isMobile) {
        writeScreenshot(
          "03-admin-community-moderation.png",
          await adminPage.screenshot({ fullPage: true })
        );
      }

      const targetRow = adminPage.locator("tr", { hasText: postTitle });
      await targetRow.getByRole("button", { name: "Delete post" }).click();

      const confirmDialog = adminPage.locator("dialog[open]");
      await expect(confirmDialog).toBeVisible();
      await confirmDialog.getByRole("button", { name: "Delete post" }).click();
      await expect(confirmDialog).toBeHidden();
      await expect(adminPage.getByText(postTitle)).toHaveCount(0);
      await assertCleanA11yAndLayout(adminPage, adminErrors);
    } finally {
      await adminPage.close();
      await adminCtx.close();
    }
  });
});
