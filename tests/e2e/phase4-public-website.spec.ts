import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// 1x1 valid transparent PNG buffer for real multipart media upload tests
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

async function assertAccessibleCleanPage(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(hasOverflow).toBe(false);
  expect(pageErrors).toEqual([]);
}

test.describe("Phase 4 Public Website & Student Experience", () => {
  test("visitors browse homepage, countdown, 7 keepsakes, themed /events/[slug], gallery, schedule, and announcements without login while strict privacy holds", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const unique = `${isMobile ? "m4" : "d4"}-${Date.now()}`;

    const pngBuffer = Buffer.from(TINY_PNG_BASE64, "base64");

    // Unique identifiers scoped per project run (desktop & mobile share ephemeral DB)
    const clubSlug = `p4-club-${unique}`.toLowerCase();
    const publicEventSlug = `p4-starlight-choir-${unique}`.toLowerCase();
    const publicEventTitle = `Starlight Choir ${unique}`;
    const clubOnlySlug = `p4-club-internal-${unique}`.toLowerCase();
    const clubOnlyTitle = `Internal Crew Brief ${unique}`;
    const draftSlug = `p4-secret-draft-${unique}`.toLowerCase();
    const draftTitle = `Secret Draft Gala ${unique}`;

    const approvedPublicPhotoTitle = `Approved Lantern Glow ${unique}`;
    const approvedPrivatePhotoTitle = `Private Media Leak ${unique}`;
    const pendingPhotoTitle = `Pending Unmoderated Photo ${unique}`;

    const publicSlotTitle = `Choir Opening Slot ${unique}`;
    const draftSlotTitle = `Hidden Draft Slot ${unique}`;
    const clubSlotTitle = `Internal Ops Slot ${unique}`;

    const publicNoticeTitle = `Public Quad Lighting ${unique}`;
    const internalNoticeTitle = `Club Only Roster Notice ${unique}`;

    const unlockedHighlightTitle = `Festive Highlights ${unique}`;
    const lockedFutureBlockTitle = `Locked Day 5 Reveal ${unique}`;

    let publicMediaId = "";
    let galleryMediaId = "";
    let privateMediaId = "";

    // ------------------------------------------------------------------
    // 1. Seed real Phase 4 fixtures via authenticated Admin API context
    // ------------------------------------------------------------------
    const adminContext = await browser.newContext({ baseURL });
    try {
      const loginRes = await adminContext.request.post("/api/auth/login", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          email: "admin.e2e@college.edu",
          password: "AdminPass2026!",
        },
      });
      expect(loginRes.status()).toBe(200);

      const clubRes = await adminContext.request.post("/api/admin/clubs", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: clubSlug,
          name: `Phase 4 Guild ${unique}`,
          isOrganizingClub: true,
          isActive: true,
        },
      });
      expect(clubRes.status()).toBe(201);
      const clubId = (await clubRes.json()).data.club.id as string;

      // Upload 1 public MediaAsset and 1 private MediaAsset
      const pubMediaRes = await adminContext.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `lantern-${unique}.png`,
            mimeType: "image/png",
            buffer: pngBuffer,
          },
          altText: `Candlelit festival stage ${unique}`,
          isPublic: "true",
        },
      });
      expect(pubMediaRes.status()).toBe(201);
      publicMediaId = (await pubMediaRes.json()).data.asset.id as string;

      const galMediaRes = await adminContext.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `gallery-${unique}.png`,
            mimeType: "image/png",
            buffer: pngBuffer,
          },
          altText: `Club gallery candlelit frame ${unique}`,
          isPublic: "true",
        },
      });
      expect(galMediaRes.status()).toBe(201);
      galleryMediaId = (await galMediaRes.json()).data.asset.id as string;

      const privMediaRes = await adminContext.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `private-${unique}.png`,
            mimeType: "image/png",
            buffer: pngBuffer,
          },
          altText: `Private backstage document ${unique}`,
          isPublic: "false",
        },
      });
      expect(privMediaRes.status()).toBe(201);
      privateMediaId = (await privMediaRes.json()).data.asset.id as string;

      // Create Public+Published, Club-Only+Published, and Draft+Public events
      const pubEventRes = await adminContext.request.post("/api/admin/events", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: publicEventSlug,
          title: publicEventTitle,
          subtitle: "An illustrated evening of acoustic carols and warm lanterns.",
          description:
            "Join the campus community in the quad for Magnificat candlelit music and winter storytelling.",
          category: "Music",
          venue: `Main Auditorium ${unique}`,
          startsAt: "2026-12-03T18:00:00+05:30",
          endsAt: "2026-12-03T20:00:00+05:30",
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
          bannerMediaId: publicMediaId,
          clubId,
        },
      });
      expect(pubEventRes.status()).toBe(201);
      const publicEventId = (await pubEventRes.json()).data.event.id as string;

      expect(
        (
          await adminContext.request.post("/api/admin/events", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              slug: clubOnlySlug,
              title: clubOnlyTitle,
              description: "Internal organizing club rehearsal — restricted.",
              startsAt: "2026-12-04T10:00:00+05:30",
              endsAt: "2026-12-04T12:00:00+05:30",
              publicationStatus: "PUBLISHED",
              visibility: "CLUB_ONLY",
              clubId,
            },
          })
        ).status()
      ).toBe(201);
      const clubOnlyListRes = await adminContext.request.get("/api/admin/events");
      const clubOnlyEvent = (await clubOnlyListRes.json()).data.events.find(
        (ev: { slug: string }) => ev.slug === clubOnlySlug
      ) as { id: string };

      expect(
        (
          await adminContext.request.post("/api/admin/events", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              slug: draftSlug,
              title: draftTitle,
              description: "Unpublished event draft — must return 404 publicly.",
              startsAt: "2026-12-06T18:00:00+05:30",
              endsAt: "2026-12-06T20:00:00+05:30",
              publicationStatus: "DRAFT",
              visibility: "PUBLIC",
            },
          })
        ).status()
      ).toBe(201);

      // Gallery items: 1 approved+gallery, 1 approved+private, 1 pending+gallery
      expect(
        (
          await adminContext.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: approvedPublicPhotoTitle,
              caption: "Approved club keepsake frame.",
              category: "Lanterns",
              mediaAssetId: galleryMediaId,
              eventId: publicEventId,
              moderationStatus: "APPROVED",
              isFeatured: true,
              sortOrder: 1,
            },
          })
        ).status()
      ).toBe(201);

      // Private media cannot be APPROVED via API (MAG-P2-DEF-004 defense), and stays hidden if PENDING
      expect(
        (
          await adminContext.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: approvedPrivatePhotoTitle,
              mediaAssetId: privateMediaId,
              eventId: publicEventId,
              moderationStatus: "APPROVED",
              isFeatured: false,
            },
          })
        ).status()
      ).toBe(400);

      expect(
        (
          await adminContext.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: approvedPrivatePhotoTitle,
              mediaAssetId: privateMediaId,
              eventId: publicEventId,
              moderationStatus: "PENDING",
              isFeatured: false,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminContext.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: pendingPhotoTitle,
              mediaAssetId: galleryMediaId,
              eventId: publicEventId,
              moderationStatus: "PENDING",
            },
          })
        ).status()
      ).toBe(201);

      // Schedule items: 1 public published, 1 draft, 1 club-only event slot
      expect(
        (
          await adminContext.request.post("/api/admin/schedule", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              eventId: publicEventId,
              dayDate: "2026-12-03T00:00:00+05:30",
              startTime: "18:00",
              endTime: "19:30",
              title: publicSlotTitle,
              venue: `Quad Stage ${unique}`,
              isPublished: true,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminContext.request.post("/api/admin/schedule", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              eventId: publicEventId,
              dayDate: "2026-12-03T00:00:00+05:30",
              startTime: "20:00",
              endTime: "21:00",
              title: draftSlotTitle,
              isPublished: false,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminContext.request.post("/api/admin/schedule", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              eventId: clubOnlyEvent.id,
              dayDate: "2026-12-04T00:00:00+05:30",
              startTime: "10:00",
              endTime: "11:00",
              title: clubSlotTitle,
              isPublished: true,
            },
          })
        ).status()
      ).toBe(201);

      // Announcements: 1 public published vs 1 internal CLUB_MEMBERS published
      expect(
        (
          await adminContext.request.post("/api/admin/announcements", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: publicNoticeTitle,
              body: "Welcome to Magnificat 2026! Gates open at 5:30 PM IST.",
              priority: "IMPORTANT",
              audience: "PUBLIC",
              status: "PUBLISHED",
              pinned: true,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminContext.request.post("/api/admin/announcements", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: internalNoticeTitle,
              body: "Backstage volunteer shift instructions — internal only.",
              priority: "URGENT",
              audience: "CLUB_MEMBERS",
              status: "PUBLISHED",
            },
          })
        ).status()
      ).toBe(201);

      // Content blocks: 1 unlocked highlight + 1 future Day 5 reveal (locked on Nov 27)
      expect(
        (
          await adminContext.request.post("/api/admin/content", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              key: `p4.highlight.${unique}`.toLowerCase(),
              section: "highlights",
              title: unlockedHighlightTitle,
              body: "Curated campus highlights prepared by festival coordinators.",
              isPublished: true,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminContext.request.post("/api/admin/content", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              key: `p4.day5.${unique}`.toLowerCase(),
              section: "daily_reveal",
              title: lockedFutureBlockTitle,
              body: "Locked until Dec 5, 2026 midnight IST.",
              dataJson: { festivalDay: 5 },
              isPublished: true,
            },
          })
        ).status()
      ).toBe(201);
    } finally {
      await adminContext.close();
    }

    // ------------------------------------------------------------------
    // 2. Unauthenticated Guest Browsing in Non-IST TZ (America/New_York)
    // ------------------------------------------------------------------
    const guestContext = await browser.newContext({
      baseURL,
      locale: "en-US",
      timezoneId: "America/New_York",
      ...(isMobile ? { viewport: { width: 412, height: 915 } } : {}),
    });
    const page = await guestContext.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    try {
      // A. Public Homepage (/)
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: /Santa's Christmas Journey/i })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: /Countdown to Magnificat|Festival Live Now|Magnificat 2026 Archive/i })
      ).toBeVisible();
      await expect(page.getByText("Asia/Kolkata (IST)")).toBeVisible();

      // Background Music Control is present and never autoplays
      const musicBtn = page.getByRole("button", {
        name: /Play background music/i,
      });
      await expect(musicBtn).toBeVisible();

      // Interactive 7 Christmas Objects + Motion Pause toggle
      const props = [
        { label: "Christmas Tree", pose: "ornament-hang" },
        { label: "Ornaments", pose: "lantern-wave" },
        { label: "Mailbox", pose: "mailbox-peek" },
        { label: "Scrapbook", pose: "scroll-read" },
        { label: "Telephone", pose: "bell-cheer" },
        { label: "Gift Box", pose: "sleigh-arrive" },
        { label: "Treasure Map", pose: "compass-point" },
      ] as const;

      for (const prop of props) {
        const btn = page.getByRole("button", { name: prop.label });
        await btn.click();
        await expect(btn).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByText(`Pose: ${prop.pose}`)).toBeVisible();
      }

      const motionBtn = page.getByRole("button", { name: "Pause animations" });
      await motionBtn.click();
      await expect(
        page.getByRole("button", { name: "Play animations" })
      ).toBeVisible();
      await page.getByRole("button", { name: "Play animations" }).click();
      await expect(
        page.getByRole("button", { name: "Pause animations" })
      ).toBeVisible();

      // Strict privacy checks on homepage
      await expect(page.getByText(publicEventTitle).first()).toBeVisible();
      await expect(page.getByText(clubOnlyTitle)).toHaveCount(0);
      await expect(page.getByText(draftTitle)).toHaveCount(0);
      await expect(page.getByText(approvedPrivatePhotoTitle)).toHaveCount(0);
      await expect(page.getByText(pendingPhotoTitle)).toHaveCount(0);
      await expect(page.getByText(internalNoticeTitle)).toHaveCount(0);
      await expect(page.getByText(lockedFutureBlockTitle)).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /upload/i })
      ).toHaveCount(0);

      await assertAccessibleCleanPage(page, pageErrors);

      // B. Events Directory (/events) and Individual Themed Route (/events/[slug])
      await page.goto("/events");
      await expect(
        page.getByRole("heading", { name: /Festival Events Directory/i })
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: publicEventTitle })
      ).toBeVisible();
      await expect(page.getByText(clubOnlyTitle)).toHaveCount(0);
      await expect(page.getByText(draftTitle)).toHaveCount(0);
      await assertAccessibleCleanPage(page, pageErrors);

      await page.goto(`/events/${publicEventSlug}`);
      await expect(
        page.getByRole("heading", { name: publicEventTitle })
      ).toBeVisible();
      await expect(page.getByText(`Main Auditorium ${unique}`).first()).toBeVisible();
      await expect(page.getByText(publicSlotTitle).first()).toBeVisible();
      await expect(page.getByText(draftSlotTitle)).toHaveCount(0);
      await expect(page.getByText(approvedPublicPhotoTitle)).toHaveCount(0);
      await expect(page.getByText(approvedPrivatePhotoTitle)).toHaveCount(0);
      await assertAccessibleCleanPage(page, pageErrors);

      // CLUB_ONLY and DRAFT event slugs must return HTTP 404 to guests
      const clubOnlyRes = await page.goto(`/events/${clubOnlySlug}`);
      expect(clubOnlyRes?.status()).toBe(404);
      const draftRes = await page.goto(`/events/${draftSlug}`);
      expect(draftRes?.status()).toBe(404);

      // C. Club-Only Gallery (/gallery) & Community (/community) redirect guests to /login
      await page.goto("/gallery");
      await expect(page).toHaveURL(/\/login\?next=(?:%2F|\/)gallery/);
      await page.goto("/community");
      await expect(page).toHaveURL(/\/login\?next=(?:%2F|\/)community/);
      await assertAccessibleCleanPage(page, pageErrors);

      // D. Public Schedule (/schedule) + Dec 1-12 Archive filter
      await page.goto("/schedule");
      await expect(
        page.getByRole("heading", { name: /Festival Daily Schedule & Archive/i })
      ).toBeVisible();
      await expect(page.getByText(publicSlotTitle).first()).toBeVisible();
      await expect(page.getByText(draftSlotTitle)).toHaveCount(0);
      await expect(page.getByText(clubSlotTitle)).toHaveCount(0);

      await page
        .getByRole("navigation", { name: "Filter schedule by December 2026 day" })
        .locator('a[href="/schedule?day=2026-12-03"]')
        .click();
      await expect(page).toHaveURL(/day=2026-12-03/);
      await expect(page.getByText(publicSlotTitle).first()).toBeVisible();
      await assertAccessibleCleanPage(page, pageErrors);

      // E. Public Announcements & Highlights (/announcements)
      await page.goto("/announcements");
      await expect(
        page.getByRole("heading", { name: /Public Announcements & Highlights/i })
      ).toBeVisible();
      await expect(page.getByText(publicNoticeTitle).first()).toBeVisible();
      await expect(page.getByText(unlockedHighlightTitle).first()).toBeVisible();
      await expect(page.getByText(internalNoticeTitle)).toHaveCount(0);
      await expect(page.getByText(lockedFutureBlockTitle)).toHaveCount(0);
      await assertAccessibleCleanPage(page, pageErrors);

      // F. Read-only Public JSON Endpoints Return HTTP 200 Without Auth & Never Leak Private or Club-Only Items
      for (const apiPath of [
        "/api/public/overview",
        "/api/public/schedule",
        "/api/public/announcements",
      ]) {
        const res = await guestContext.request.get(apiPath);
        expect(res.status()).toBe(200);
        const raw = await res.text();
        expect(raw).not.toContain(clubOnlyTitle);
        expect(raw).not.toContain(draftTitle);
        expect(raw).not.toContain(approvedPublicPhotoTitle);
        expect(raw).not.toContain(approvedPrivatePhotoTitle);
        expect(raw).not.toContain(pendingPhotoTitle);
        expect(raw).not.toContain(draftSlotTitle);
        expect(raw).not.toContain(clubSlotTitle);
        expect(raw).not.toContain(internalNoticeTitle);
        expect(raw).not.toContain(lockedFutureBlockTitle);
      }

      // Club-members-only JSON endpoints must return 401 to guests
      for (const protectedApi of [
        "/api/gallery",
        "/api/public/gallery",
        "/api/community/posts",
      ]) {
        expect((await guestContext.request.get(protectedApi)).status()).toBe(401);
      }

      // Public event banner serves HTTP 200 to guests; gallery & private media refuse unauthenticated access
      expect((await guestContext.request.get(`/api/media/${publicMediaId}`)).status()).toBe(200);
      expect(
        (await guestContext.request.get(`/api/media/${galleryMediaId}`)).status()
      ).toBe(403);
      expect([401, 403]).toContain(
        (await guestContext.request.get(`/api/media/${privateMediaId}`)).status()
      );

      // G. Reduced-Motion Preference Respects Homepage Cleanly
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: /Santa's Christmas Journey/i })
      ).toBeVisible();
      await assertAccessibleCleanPage(page, pageErrors);
    } finally {
      await guestContext.close();
    }
  });
});
