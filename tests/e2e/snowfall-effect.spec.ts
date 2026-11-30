import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "QA",
  "evidence",
  "snow-effect"
);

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

function createSnowPhotoPng(): Buffer {
  const width = 360;
  const height = 280;
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      const border = x < 10 || y < 10 || x >= width - 10 || y >= height - 10;
      raw[px] = border ? 214 : 84;
      raw[px + 1] = border ? 180 : 24;
      raw[px + 2] = border ? 119 : 47;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function waitForStablePaint(page: Page) {
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });
}

async function bufferScreenshot(
  pending: Map<string, Buffer>,
  filename: string,
  page: Page
) {
  await waitForStablePaint(page);
  pending.set(filename, await page.screenshot({ fullPage: false }));
}

function flushScreenshots(pending: Map<string, Buffer>) {
  if (pending.size === 0) return;
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  for (const [filename, buf] of pending.entries()) {
    fs.writeFileSync(path.join(EVIDENCE_DIR, filename), buf);
  }
}

async function assertSnowActiveAndNonBlocking(
  page: Page,
  isMobile: boolean,
  pageErrors: string[]
) {
  const layer = page.locator('[data-snowfall-layer="true"]');
  await expect(layer).toHaveCount(1);
  await expect(layer).toHaveAttribute("aria-hidden", "true");
  await expect(layer).toHaveAttribute("data-animations-enabled", "true");

  const metrics = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-snowfall-layer="true"]');
    if (!el) return null;
    const style = getComputedStyle(el);
    const coreFlakes = Array.from(
      el.querySelectorAll<HTMLElement>('[data-snowflake-tier="core"]')
    );
    const desktopFlakes = Array.from(
      el.querySelectorAll<HTMLElement>('[data-snowflake-tier="desktop"]')
    );
    const visibleCore = coreFlakes.filter(
      (f) => getComputedStyle(f).display !== "none"
    );
    const visibleDesktop = desktopFlakes.filter(
      (f) => getComputedStyle(f).display !== "none"
    );
    const sampleCoreStyle = visibleCore[0]
      ? getComputedStyle(visibleCore[0])
      : null;

    return {
      display: style.display,
      position: style.position,
      pointerEvents: style.pointerEvents,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      visibleCoreCount: visibleCore.length,
      visibleDesktopCount: visibleDesktop.length,
      animationName: sampleCoreStyle?.animationName ?? "",
      flakePointerEvents: sampleCoreStyle?.pointerEvents ?? "",
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics!.display).not.toBe("none");
  expect(metrics!.position).toBe("fixed");
  expect(metrics!.pointerEvents).toBe("none");
  expect(metrics!.flakePointerEvents).toBe("none");
  expect(metrics!.overflowX).toBe(false);
  expect(metrics!.visibleCoreCount).toBe(12);
  expect(metrics!.visibleDesktopCount).toBe(isMobile ? 0 : 12);
  expect(metrics!.animationName).toContain("magnificat-snowfall-drift");

  // Verify interactive controls in header and main sit cleanly above snow and remain clickable
  const interactiveOk = await page.evaluate(() => {
    const snowLayer = document.querySelector<HTMLElement>('[data-snowfall-layer="true"]');
    const snowZ = snowLayer ? Number(getComputedStyle(snowLayer).zIndex) || 0 : 0;
    const headerRow = document.querySelector<HTMLElement>("header > div");
    const headerZ = headerRow ? Number(getComputedStyle(headerRow).zIndex) || 0 : 0;

    const candidates = [
      document.querySelector<HTMLElement>("header nav a"),
      document.querySelector<HTMLElement>("main a[href], main button, main input"),
    ].filter((el): el is HTMLElement => el !== null);

    const mainInteractiveZOk = candidates
      .filter((el) => el.closest("main") !== null)
      .every((el) => (Number(getComputedStyle(el).zIndex) || 0) > snowZ);

    const hitsOk = candidates.every((candidate) => {
      candidate.scrollIntoView({ block: "center" });
      const rect = candidate.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return true;
      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      );
      return hit !== null && (hit === candidate || candidate.contains(hit));
    });

    window.scrollTo(0, 0);
    return headerZ > snowZ && mainInteractiveZOk && hitsOk;
  });
  expect(interactiveOk).toBe(true);

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  expect(pageErrors).toEqual([]);
}

test.describe("Site-Wide Christmas Snowfall Effect", () => {
  test("verifies snowfall across public, gallery, event, admin, member, and login routes, responsive counts, route transitions & reduced motion", async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000);
    const baseURL = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";
    const isMobile = testInfo.project.name.includes("mobile");
    const unique = `${isMobile ? "sm" : "sd"}-${Date.now()}`;
    const pendingScreenshots = new Map<string, Buffer>();

    const eventSlug = `snow-carols-${unique}`.toLowerCase();
    const memberEmail = `snow.member.${unique}@college.edu`;

    // ----------------------------------------------------------------
    // 1. Seed minimal Admin, Club Member, Event & Approved Public Photo
    // ----------------------------------------------------------------
    const adminCtx = await browser.newContext({
      baseURL,
      viewport: isMobile
        ? { width: 412, height: 915 }
        : { width: 1280, height: 800 },
    });
    const adminErrors: string[] = [];
    const adminPage = await adminCtx.newPage();
    adminPage.on("pageerror", (err) => adminErrors.push(err.message));

    try {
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

      // Reuse existing active organizing club if present so sibling specs aren't affected
      const clubsRes = await adminCtx.request.get("/api/admin/clubs");
      expect(clubsRes.status()).toBe(200);
      const clubsJson = (await clubsRes.json()) as {
        data: {
          clubs: Array<{ id: string; isOrganizingClub: boolean; isActive: boolean }>;
        };
      };
      let clubId =
        clubsJson.data.clubs.find((c) => c.isOrganizingClub && c.isActive)?.id ??
        "";

      if (!clubId) {
        const clubRes = await adminCtx.request.post("/api/admin/clubs", {
          headers: { "X-Requested-With": "fetch" },
          data: {
            slug: `snow-club-${unique}`,
            name: `Snowfall Choir Club ${unique}`,
            isOrganizingClub: true,
            isActive: true,
          },
        });
        expect(clubRes.status()).toBe(201);
        clubId = (await clubRes.json()).data.club.id as string;
      }

      const evRes = await adminCtx.request.post("/api/admin/events", {
        headers: { "X-Requested-With": "fetch" },
        data: {
          slug: eventSlug,
          title: `Snowfall Carols ${unique}`,
          subtitle: "Winter courtyard carols under gentle December snow.",
          description: "A festive evening chorus celebrating Letters from Christmas.",
          startsAt: "2026-12-08T18:00:00+05:30",
          endsAt: "2026-12-08T20:00:00+05:30",
          publicationStatus: "PUBLISHED",
          visibility: "PUBLIC",
          clubId,
        },
      });
      expect(evRes.status()).toBe(201);
      const eventId = (await evRes.json()).data.event.id as string;

      const mediaRes = await adminCtx.request.post("/api/media", {
        headers: { "X-Requested-With": "fetch" },
        multipart: {
          file: {
            name: `snow-tree-${unique}.png`,
            mimeType: "image/png",
            buffer: createSnowPhotoPng(),
          },
          altText: `Magnificat winter tree frame ${unique}`,
          isPublic: "true",
        },
      });
      expect(mediaRes.status()).toBe(201);
      const mediaId = (await mediaRes.json()).data.asset.id as string;

      expect(
        (
          await adminCtx.request.post("/api/admin/gallery", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              title: `Courtyard Lanterns ${unique}`,
              caption: "Approved festive frame for snowfall verification.",
              category: "Winter Stage",
              mediaAssetId: mediaId,
              eventId,
              moderationStatus: "APPROVED",
              isFeatured: true,
              sortOrder: 1,
            },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await adminCtx.request.post("/api/admin/invitations", {
            headers: { "X-Requested-With": "fetch" },
            data: {
              email: memberEmail,
              inviteeName: "Snowfall Verifier",
              roleKey: "CLUB_MEMBER",
              clubId,
              clubMemberType: "ORGANIZING_TEAM",
            },
          })
        ).status()
      ).toBe(201);
      const delivRes = await adminCtx.request.get(
        `/api/test/invitations?email=${encodeURIComponent(memberEmail)}`
      );
      const token = new URL(
        `${baseURL}${(await delivRes.json()).data.deliveries[0].acceptPath as string}`
      ).searchParams.get("token")!;

      const acceptCtx = await browser.newContext({ baseURL });
      try {
        expect(
          (
            await acceptCtx.request.post("/api/auth/invitations/accept", {
              headers: { "X-Requested-With": "fetch" },
              data: {
                token,
                name: "Snowfall Verifier",
                password: "MemberPass2026!",
              },
            })
          ).status()
        ).toBe(201);
      } finally {
        await acceptCtx.close();
      }

      // Admin Dashboard + Admin Students & Invites
      await adminPage.goto("/admin");
      await expect(
        adminPage.getByRole("heading", { name: "Admin Dashboard" })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(adminPage, isMobile, adminErrors);
      if (!isMobile) {
        await bufferScreenshot(
          pendingScreenshots,
          "admin-dashboard-desktop.png",
          adminPage
        );
      }

      await adminPage.goto("/admin/students");
      await expect(
        adminPage.getByRole("heading", { name: "Student & Invitation Management" })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(adminPage, isMobile, adminErrors);
    } finally {
      await adminPage.close();
      await adminCtx.close();
    }

    // ----------------------------------------------------------------
    // 2. Club Member Dashboard
    // ----------------------------------------------------------------
    const memberCtx = await browser.newContext({
      baseURL,
      viewport: isMobile
        ? { width: 412, height: 915 }
        : { width: 1280, height: 800 },
    });
    const memberErrors: string[] = [];
    const memberPage = await memberCtx.newPage();
    memberPage.on("pageerror", (err) => memberErrors.push(err.message));

    try {
      expect(
        (
          await memberCtx.request.post("/api/auth/login", {
            headers: { "X-Requested-With": "fetch" },
            data: { email: memberEmail, password: "MemberPass2026!" },
          })
        ).status()
      ).toBe(200);
      await memberPage.goto("/member");
      await expect(
        memberPage.getByRole("heading", { name: "Club Member Dashboard" })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(memberPage, isMobile, memberErrors);

      // Authenticated Club Member sees snowfall on /gallery & /community
      await memberPage.goto("/gallery");
      await expect(
        memberPage.getByRole("heading", { name: /Magnificat Club Photo Gallery/i })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(memberPage, isMobile, memberErrors);
      if (!isMobile) {
        await bufferScreenshot(pendingScreenshots, "gallery-desktop.png", memberPage);
      }
      await memberPage.goto("/community");
      await expect(
        memberPage.getByRole("heading", { name: /Club Community Board/i })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(memberPage, isMobile, memberErrors);
    } finally {
      await memberPage.close();
      await memberCtx.close();
    }

    // ----------------------------------------------------------------
    // 3. Public Routes, Route Transitions, Reduced Motion & Preference Hook
    // ----------------------------------------------------------------
    const guestCtx = await browser.newContext({
      baseURL,
      viewport: isMobile
        ? { width: 412, height: 915 }
        : { width: 1280, height: 800 },
    });
    const guestErrors: string[] = [];
    const page = await guestCtx.newPage();
    page.on("pageerror", (err) => guestErrors.push(err.message));

    try {
      // Homepage
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: /Santa's Christmas Journey/i })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(page, isMobile, guestErrors);
      if (isMobile) {
        await bufferScreenshot(pendingScreenshots, "homepage-mobile.png", page);
      } else {
        await bufferScreenshot(pendingScreenshots, "homepage-desktop.png", page);
      }

      // Navigate via header Link to Schedule -> confirm snow remains active across public navigation
      await page.locator('header nav a[href="/schedule"]').click();
      await expect(page).toHaveURL(/\/schedule$/);
      await expect(
        page.getByRole("heading", { name: /Festival Daily Schedule & Archive/i })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(page, isMobile, guestErrors);

      // Individual Event Page
      await page.goto(`/events/${eventSlug}`);
      await expect(
        page.getByRole("heading", { name: `Snowfall Carols ${unique}` })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(page, isMobile, guestErrors);

      // Navigate via header Link to Login Page
      await page.locator('header nav a[href="/login"]').click();
      await expect(page).toHaveURL(/\/login$/);
      await expect(
        page.getByRole("heading", { name: /Sign in to Magnificat/i })
      ).toBeVisible();
      await assertSnowActiveAndNonBlocking(page, isMobile, guestErrors);

      // Verify reduced-motion disables snowfall animations and hides overlay cleanly
      await page.emulateMedia({ reducedMotion: "reduce" });
      await waitForStablePaint(page);
      const reducedMetrics = await page.evaluate(() => {
        const layer = document.querySelector<HTMLElement>(
          '[data-snowfall-layer="true"]'
        );
        const flake = layer?.querySelector<HTMLElement>(".magnificate-snowflake");
        const snowAnims = document
          .getAnimations()
          .filter(
            (anim) =>
              anim instanceof CSSAnimation &&
              anim.animationName.includes("magnificat-snowfall-drift")
          );
        return {
          reducedAttr: layer?.getAttribute("data-reduced-motion"),
          layerDisplay: layer ? getComputedStyle(layer).display : "",
          flakeAnimation: flake ? getComputedStyle(flake).animationName : "",
          activeSnowAnims: snowAnims.length,
        };
      });
      expect(reducedMetrics.reducedAttr).toBe("true");
      expect(reducedMetrics.layerDisplay).toBe("none");
      expect(reducedMetrics.flakeAnimation).toBe("none");
      expect(reducedMetrics.activeSnowAnims).toBe(0);

      // Restore normal motion and confirm shared global animation preference hook
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate(() => {
        window.localStorage.setItem("magnificate:animations-enabled", "false");
      });
      await page.reload();
      await expect(
        page.locator('[data-snowfall-layer="true"]')
      ).toHaveAttribute("data-animations-enabled", "false");
      const disabledDisplay = await page.evaluate(() => {
        const layer = document.querySelector<HTMLElement>(
          '[data-snowfall-layer="true"]'
        );
        return layer ? getComputedStyle(layer).display : "";
      });
      expect(disabledDisplay).toBe("none");

      await page.evaluate(() => {
        window.localStorage.removeItem("magnificate:animations-enabled");
      });
      await page.reload();
      await expect(
        page.locator('[data-snowfall-layer="true"]')
      ).toHaveAttribute("data-animations-enabled", "true");
      expect(guestErrors).toEqual([]);

      flushScreenshots(pendingScreenshots);
    } finally {
      await page.close();
      await guestCtx.close();
    }
  });
});
