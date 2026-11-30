import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "QA",
  "evidence",
  "phase4-branding"
);

// Hold screenshots in memory and flush once at test completion so writing files
// inside the repo never triggers `next dev` webpack recompilation mid-run.
async function bufferScreenshot(
  pending: Map<string, Buffer>,
  filename: string,
  page: Page,
  options?: { fullPage?: boolean }
) {
  await waitForVisibleImages(page);
  pending.set(filename, await page.screenshot(options));
}

function flushScreenshots(pending: Map<string, Buffer>) {
  if (pending.size === 0) return;
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  for (const [filename, buf] of pending.entries()) {
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), buf);
  }
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

function createFestivePng(
  width: number,
  height: number,
  bgRgb: [number, number, number],
  accentRgb: [number, number, number]
): Buffer {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      const border = x < 12 || y < 12 || x >= width - 12 || y >= height - 12;
      const star =
        Math.abs(x - width / 2) + Math.abs(y - height / 2) < Math.min(width, height) * 0.28;
      const [r, g, b] = border || star ? accentRgb : bgRgb;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function waitForVisibleImages(page: Page) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 4000);
          img.addEventListener(
            "load",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
          img.addEventListener(
            "error",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      })
    );
  });
}

async function assertCleanA11y(page: Page, pageErrors: string[]) {
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(hasOverflow).toBe(false);
  expect(pageErrors).toEqual([]);
}

async function assertHeaderCmsBrand(
  page: Page,
  expectedHref: string
) {
  const header = page.locator("header");
  await expect(header).toContainText("Magnificat 2026");
  await expect(header).toContainText("Christmas Festival");
  await expect(header).not.toContainText("Magnificate");

  const cmsImg = header.locator('img[src="/branding/cms-logo-animated.svg"]');
  await expect(cmsImg).toBeVisible();
  const dims = await cmsImg.evaluate((el) => {
    const img = el as HTMLImageElement;
    return {
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      rectWidth: img.getBoundingClientRect().width,
      rectHeight: img.getBoundingClientRect().height,
    };
  });
  expect(dims.complete).toBe(true);
  expect(dims.naturalWidth).toBe(426);
  expect(dims.naturalHeight).toBe(432);
  expect(dims.rectWidth).toBeGreaterThan(20);
  expect(dims.rectHeight).toBeGreaterThan(20);

  const link = header.locator('a:has(img[src="/branding/cms-logo-animated.svg"])');
  await expect(link).toHaveAttribute("href", expectedHref);
}

test.describe("Phase 4 Christmas Tree Gallery, Lightbox & Global CMS Branding", () => {
  test("verifies global CMS header across portals, dynamic Christmas tree layouts (0/1/4/15+), accessible lightbox, image error fallback & reduced motion", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const unique = `${isMobile ? "m5" : "d5"}-${Date.now()}`;
    const treePalette: Array<{
      bg: [number, number, number];
      accent: [number, number, number];
      w: number;
      h: number;
    }> = [
      { bg: [84, 24, 47], accent: [214, 180, 119], w: 480, h: 360 }, // Burgundy & Gold landscape
      { bg: [20, 83, 45], accent: [232, 206, 160], w: 360, h: 480 }, // Pine & Soft Gold portrait
      { bg: [30, 58, 95], accent: [253, 248, 238], w: 400, h: 400 }, // Navy & Parchment square
      { bg: [127, 29, 29], accent: [214, 180, 119], w: 480, h: 320 }, // Cranberry & Gold landscape
    ];

    const pendingScreenshots = new Map<string, Buffer>();

    const soloCat = `solo-${unique}`;
    const bunchCat = `bunch-${unique}`;
    const bulkCat = `tree-${unique}`;

    let eventSlug = "";
    let bannerAssetId = "";
    let publicAssetIds: string[] = [];
    let primaryAssetId = "";
    let privateAssetId = "";
    let memberEmail = "";

    // 1. Seed 16 approved public photos (1 solo, 4 bunch, 11 tree) + 1 private asset via Admin
    const adminCtx = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 800 },
    });
    const adminPage = await adminCtx.newPage();
    const adminErrors: string[] = [];
    adminPage.on("pageerror", (err) => adminErrors.push(err.message));

    try {
      await adminPage.goto("/login");
      await assertHeaderCmsBrand(adminPage, "/");

      expect(
        (
          await adminCtx.request.post("/api/auth/login", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              email: "admin.e2e@college.edu",
              password: "AdminPass2026!",
            },
          })
        ).status()
      ).toBe(200);

      // Admin Portal header CMS link resolves to /admin
      await adminPage.goto("/admin");
      await assertHeaderCmsBrand(adminPage, "/admin");
      await assertCleanA11y(adminPage, adminErrors);
      if (!isMobile) {
        await bufferScreenshot(
          pendingScreenshots,
          "05-admin-dashboard-header.png",
          adminPage
        );
      }
      await adminPage.close();

      // Ensure organizing club + active member to check /member header too
      const clubRes = await adminCtx.request.post("/api/admin/clubs", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: `cms-club-${unique}`.toLowerCase(),
          name: `CMS Organizing Club ${unique}`,
          isOrganizingClub: true,
          isActive: true,
        },
      });
      expect(clubRes.status()).toBe(201);
      const clubId = (await clubRes.json()).data.club.id as string;

      memberEmail = `cms.member.${unique}@college.edu`;
      expect(
        (
          await adminCtx.request.post("/api/admin/invitations", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              email: memberEmail,
              inviteeName: "CMS Member",
              roleKey: "CLUB_MEMBER",
              clubId,
              clubMemberType: "ORGANIZING_TEAM",
            },
          })
        ).status()
      ).toBe(201);
      const delivJson = await (
        await adminCtx.request.get(
          `/api/test/invitations?email=${encodeURIComponent(memberEmail)}`
        )
      ).json();
      const memToken = new URL(
        `${baseURL}${delivJson.data.deliveries[0].acceptPath as string}`
      ).searchParams.get("token")!;

      const acceptCtx = await browser.newContext({ baseURL });
      try {
        expect(
          (
            await acceptCtx.request.post("/api/auth/invitations/accept", {
              headers: { "X-Requested-With": "fetch" },
              data: {
                token: memToken,
                name: "CMS Member",
                password: "MemberPass2026!",
              },
            })
          ).status()
        ).toBe(201);
      } finally {
        await acceptCtx.close();
      }

      // Upload colorful festive public media assets (including non-square aspect ratios) & 1 private asset
      publicAssetIds = [];
      for (let i = 0; i < treePalette.length; i += 1) {
        const spec = treePalette[i]!;
        const pubMediaRes = await adminCtx.request.post("/api/media", {
          headers: { "X-Requested-With": "fetch" },
          multipart: {
            file: {
              name: `tree-public-${i}-${unique}.png`,
              mimeType: "image/png",
              buffer: createFestivePng(spec.w, spec.h, spec.bg, spec.accent),
            },
            altText: `Festival choir polaroid ${i + 1} ${unique}`,
            isPublic: "true",
          },
        });
        expect(pubMediaRes.status()).toBe(201);
        publicAssetIds.push((await pubMediaRes.json()).data.asset.id as string);
      }
      primaryAssetId = publicAssetIds[0]!;

      const privMediaRes = await adminCtx.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `tree-private-${unique}.png`,
            mimeType: "image/png",
            buffer: createFestivePng(120, 120, [84, 24, 47], [255, 255, 255]),
          },
          altText: "Confidential rehearsal list",
          isPublic: "false",
        },
      });
      expect(privMediaRes.status()).toBe(201);
      privateAssetId = (await privMediaRes.json()).data.asset.id as string;

      const bannerRes = await adminCtx.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `event-banner-${unique}.png`,
            mimeType: "image/png",
            buffer: createFestivePng(480, 320, [84, 24, 47], [214, 180, 119]),
          },
          altText: `Public gala stage banner ${unique}`,
          isPublic: "true",
        },
      });
      expect(bannerRes.status()).toBe(201);
      bannerAssetId = (await bannerRes.json()).data.asset.id as string;

      eventSlug = `cms-choir-${unique}`.toLowerCase();
      const evRes = await adminCtx.request.post("/api/admin/events", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: eventSlug,
          title: `Magnificat Gala ${unique}`,
          description: "Official festive choir performance.",
          startsAt: "2026-12-12T11:00:00+05:30",
          endsAt: "2026-12-12T14:00:00+05:30",
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
          bannerMediaId: bannerAssetId,
          clubId,
        },
      });
      expect(evRes.status()).toBe(201);
      const eventId = (await evRes.json()).data.event.id as string;

      // Create 1 solo, 4 bunch, 11 bulk = 16 approved public photos
      const specs: Array<{ title: string; caption: string; category: string; featured: boolean }> = [
        {
          title: `Apex Star Photo ${unique}`,
          caption: "Candlelit opening chorus under the golden star.",
          category: soloCat,
          featured: true,
        },
        ...Array.from({ length: 4 }, (_, i) => ({
          title: `Quartet Frame ${i + 1} ${unique}`,
          caption: `Handwritten carol frame #${i + 1}`,
          category: bunchCat,
          featured: i === 0,
        })),
        ...Array.from({ length: 11 }, (_, i) => ({
          title: `Tree Memory ${i + 1} ${unique}`,
          caption: `December evening reflection #${i + 1}`,
          category: bulkCat,
          featured: false,
        })),
      ];

      for (let i = 0; i < specs.length; i += 1) {
        const s = specs[i]!;
        expect(
          (
            await adminCtx.request.post("/api/admin/gallery", {
              headers: { "X-Requested-With": "fetch" },
              data: {
                title: s.title,
                caption: s.caption,
                category: s.category,
                mediaAssetId: publicAssetIds[i % publicAssetIds.length]!,
                eventId,
                moderationStatus: "APPROVED",
                isFeatured: s.featured,
                sortOrder: i + 1,
              },
            })
          ).status()
        ).toBe(201);
      }
    } finally {
      await adminCtx.close();
    }

    // 2. Unauthenticated visitor checks: SVG asset integrity, header across public sections, and strict /gallery + direct image blocking
    const guestCtx = await browser.newContext({
      baseURL,
      viewport: isMobile ? { width: 412, height: 915 } : { width: 1280, height: 800 },
    });
    const guestPage = await guestCtx.newPage();
    try {
      const svgRes = await guestCtx.request.get("/branding/cms-logo-animated.svg");
      expect(svgRes.status()).toBe(200);
      const svgBody = await svgRes.text();
      expect(svgBody).toContain("@keyframes cms-violin");
      expect(svgBody).toContain("@keyframes cms-bar");
      expect(svgBody).toContain("prefers-reduced-motion:reduce");

      for (const route of [
        "/",
        "/events",
        `/events/${eventSlug}`,
        "/schedule",
        "/announcements",
        "/invite",
      ]) {
        await guestPage.goto(route);
        await assertHeaderCmsBrand(guestPage, "/");
        if (route === "/" && !isMobile) {
          await bufferScreenshot(
            pendingScreenshots,
            "01-public-homepage-cms-header.png",
            guestPage
          );
        }
      }

      await guestPage.goto("/gallery");
      await expect(guestPage).toHaveURL(/\/login\?next=(?:%2F|\/)gallery/);
      expect((await guestCtx.request.get("/api/gallery")).status()).toBe(401);
      expect((await guestCtx.request.get(`/api/media/${primaryAssetId}`)).status()).toBe(403);
      await guestPage.close();
    } finally {
      await guestCtx.close();
    }

    // 3. Authenticated Club Member Portal checks + 0/1/4/15+ gallery tree, lightbox & reduced-motion
    const memberCtx = await browser.newContext({
      baseURL,
      viewport: isMobile ? { width: 412, height: 915 } : { width: 1280, height: 800 },
    });
    const page = await memberCtx.newPage();
    const pageErrors: string[] = [];
    const nextImageWarnings: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "warning" && msg.text().includes("Image with src")) {
        nextImageWarnings.push(msg.text());
      }
    });

    try {
      expect(
        (
          await memberCtx.request.post("/api/auth/login", {
            headers: { "X-Requested-With": "fetch" },
            data: { email: memberEmail, password: "MemberPass2026!" },
          })
        ).status()
      ).toBe(200);
      await page.goto("/member");
      await assertHeaderCmsBrand(page, "/member");
      if (!isMobile) {
        await bufferScreenshot(
          pendingScreenshots,
          "06-club-member-dashboard-header.png",
          page
        );
      }

      // Case A: Zero photographs (empty category filter) — also warms /gallery bundle in dev
      await page.goto(`/gallery?category=empty-${unique}`);
      await assertHeaderCmsBrand(page, "/");
      await expect(
        page.getByText("No approved public photographs match the current selection yet.")
      ).toBeVisible();
      await expect(page.getByText("Christmas", { exact: true })).toBeVisible();
      await assertCleanA11y(page, pageErrors);

      // Live Branded Loading Screen verification & screenshot via /gallery Suspense streaming
      if (!isMobile) {
        await page.goto("/gallery?__loadingPreview=1", {
          waitUntil: "commit",
        });
        const loader = page.locator('[role="status"][aria-busy="true"]');
        await expect(loader).toBeVisible();
        await expect(loader).toContainText("Letters from Christmas");
        await expect(loader).toContainText("Arranging the Christmas photo tree...");
        await bufferScreenshot(
          pendingScreenshots,
          "07-branded-loading-screen.png",
          page
        );
        await expect(loader).toBeHidden();
        await expect(
          page.getByRole("heading", { name: "Magnificat Club Photo Gallery" })
        ).toBeVisible();
      }

      // Case B: 1 photograph -> centered apex Polaroid + Lightbox single-photo check
      await page.goto(`/gallery?category=${encodeURIComponent(soloCat)}`);
      const soloTreeRegion = page.getByRole("region", {
        name: /Christmas photo tree displaying 1 framed photograph/i,
      });
      await expect(soloTreeRegion).toBeVisible();
      const soloBtn = soloTreeRegion.getByRole("button", {
        name: new RegExp(`Apex Star Photo ${unique}`),
      });
      await soloBtn.click();

      const dialog = page.locator("dialog.magnificat-lightbox");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("Photograph 1 of 1");
      await expect(dialog).toContainText("Candlelit opening chorus under the golden star.");
      await expect(dialog.getByRole("button", { name: "Previous photograph" })).toBeDisabled();
      await expect(dialog.getByRole("button", { name: "Next photograph" })).toBeDisabled();
      await dialog.getByRole("button", { name: "Close photograph viewer" }).click();
      await expect(dialog).toBeHidden();
      await expect(soloBtn).toBeFocused();
      await assertCleanA11y(page, pageErrors);

      // Case C: 4 photographs -> Lightbox Prev/Next, ArrowRight/ArrowLeft, Escape, & backdrop click + natural aspect ratio check
      await page.goto(`/gallery?category=${encodeURIComponent(bunchCat)}`);
      const fourRegion = page.getByRole("region", {
        name: /Christmas photo tree displaying 4 framed photographs/i,
      });
      await expect(fourRegion).toBeVisible();
      await assertCleanA11y(page, pageErrors);

      await fourRegion
        .getByRole("button", { name: new RegExp(`Quartet Frame 1 ${unique}`) })
        .click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("Photograph 1 of 4");
      await waitForVisibleImages(page);

      // Straightened rotation & aspect-ratio preservation check inside lightbox (portrait 360x480 asset)
      const lightboxMetrics = await dialog
        .locator('img[src*="/api/media/"]')
        .evaluate((el) => {
          const img = el as HTMLImageElement;
          const rect = img.getBoundingClientRect();
          return {
            transform: getComputedStyle(img).transform,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            rectWidth: rect.width,
            rectHeight: rect.height,
          };
        });
      expect(
        lightboxMetrics.transform === "none" || lightboxMetrics.transform === ""
      ).toBe(true);
      expect(lightboxMetrics.naturalWidth).toBe(360);
      expect(lightboxMetrics.naturalHeight).toBe(480);
      const naturalRatio =
        lightboxMetrics.naturalWidth / lightboxMetrics.naturalHeight;
      const renderedRatio =
        lightboxMetrics.rectWidth / lightboxMetrics.rectHeight;
      expect(Math.abs(renderedRatio - naturalRatio)).toBeLessThan(0.08);

      await page.keyboard.press("ArrowRight");
      await expect(dialog).toContainText("Photograph 2 of 4");
      await expect(dialog).toContainText(`Quartet Frame 2 ${unique}`);

      await dialog.getByRole("button", { name: "Next photograph" }).click();
      await expect(dialog).toContainText("Photograph 3 of 4");

      await page.keyboard.press("ArrowLeft");
      await expect(dialog).toContainText("Photograph 2 of 4");

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();

      // Reopen and close by clicking outside backdrop (top-layer ::backdrop routes to <dialog>)
      await fourRegion
        .getByRole("button", { name: new RegExp(`Quartet Frame 1 ${unique}`) })
        .click();
      await expect(dialog).toBeVisible();
      await page.mouse.click(2, 2);
      await expect(dialog).toBeHidden();

      // Case D: Full tree (15+ photos -> 15 tree + >=1 additional overflow shelf, zero mobile overflow)
      await page.goto("/gallery");
      const fullTreeRegion = page.getByRole("region", {
        name: /Christmas photo tree displaying 15 framed photographs/i,
      });
      await expect(fullTreeRegion).toBeVisible();
      await expect(fullTreeRegion.getByRole("button")).toHaveCount(15);
      await expect(
        page.getByRole("heading", { name: /Additional Scrapbook Photographs/i })
      ).toBeVisible();
      await waitForVisibleImages(page);
      await assertCleanA11y(page, pageErrors);

      if (isMobile) {
        await bufferScreenshot(
          pendingScreenshots,
          "04-gallery-mobile.png",
          page,
          { fullPage: true }
        );
      } else {
        await bufferScreenshot(
          pendingScreenshots,
          "02-gallery-christmas-tree-desktop.png",
          page,
          { fullPage: true }
        );
        await fullTreeRegion.getByRole("button").first().click();
        await expect(dialog).toBeVisible();
        await bufferScreenshot(
          pendingScreenshots,
          "03-gallery-lightbox-open.png",
          page
        );
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }

      // Case E: Image loading error fallback renders gracefully inside Polaroid & Lightbox
      await page.route(`**/api/media/${primaryAssetId}`, (route) =>
        route.fulfill({ status: 404, body: "Not found" })
      );
      await page.goto(`/gallery?category=${encodeURIComponent(soloCat)}`);
      await expect(
        page.locator('[aria-label="Christmas Photo Tree Archive"][data-hydrated="true"]')
      ).toBeVisible();
      const errBtn = page.getByRole("button", {
        name: new RegExp(`Apex Star Photo ${unique}`),
      });
      await expect(errBtn).toBeVisible();
      await errBtn.click();
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByText("Photograph could not be loaded right now.")
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await page.unroute(`**/api/media/${primaryAssetId}`);

      // Case F: Reduced-motion mode + Private media restriction
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/gallery");
      await assertCleanA11y(page, pageErrors);

      expect(
        (await memberCtx.request.get(`/api/media/${privateAssetId}`)).status()
      ).toBe(403);
      expect(nextImageWarnings).toEqual([]);
      flushScreenshots(pendingScreenshots);
    } finally {
      await page.close();
      await memberCtx.close();
    }
  });
});
