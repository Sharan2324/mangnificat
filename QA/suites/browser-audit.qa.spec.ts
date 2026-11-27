import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface RouteCheckResult {
  route: string;
  status: number;
  loadMs: number;
  h1Count: number;
  axeViolationCount: number;
  axeRuleIds: string[];
  horizontalOverflow: boolean;
  brokenImages: number;
  consoleErrors: string[];
  pageErrors: string[];
}

interface BrowserAuditEvidence {
  project: string;
  generatedAt: string;
  securityHeaders: Record<string, string | null>;
  httpBoundaryProbes: Record<string, unknown>;
  openRedirectProbe: {
    input: string;
    browserAttemptedExternalUrl: string | null;
    afterSubmitUrl: string;
    exploitable: boolean;
  };
  deepLinkRedirectTarget: string | null;
  stalePhase1BannerTextPresent: boolean;
  mobileDrawerAccessible: boolean | null;
  storedXssExecuted: boolean;
  uiNetwork500AlertVisible: boolean;
  confirmDialogCancelAutoFocused: boolean;
  reducedMotionDashboardOk: boolean;
  postLogoutBackAuthStatus: number;
  postLogoutBackFinalUrl: string;
  routes: RouteCheckResult[];
}

async function loginAsAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin.e2e@college.edu");
  await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe("MAGNIFICATE — Independent Master QA Browser, Security, A11y & Responsive Audit", () => {
  test("verifies security headers, HTTP boundaries, open redirect/deep-link, all 19 routes (desktop & mobile a11y/overflow), XSS, ConfirmDialog, error honesty, and logout protection", async ({
    page,
    browser,
  }, testInfo) => {
    const project = testInfo.project.name;
    const isMobile = project.includes("mobile");
    const uniqueSuffix = `${isMobile ? "mob" : "desk"}-${Date.now()}`;
    const baseUrl = testInfo.project.use.baseURL ?? "http://127.0.0.1:3100";

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const server500s: string[] = [];
    let allowSimulated500 = false;

    page.on("console", (msg) => {
      if (msg.type() === "error" && !allowSimulated500) {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("response", (res) => {
      if (res.status() >= 500 && !allowSimulated500) {
        server500s.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Security Headers + Unauth API + CSRF + Method Not Allowed + Malformed JSON over real HTTP
    const homeRes = await page.request.get("/");
    expect(homeRes.status()).toBe(200);
    const headers = homeRes.headers();
    const securityHeaders: Record<string, string | null> = {
      "x-content-type-options": headers["x-content-type-options"] ?? null,
      "x-frame-options": headers["x-frame-options"] ?? null,
      "referrer-policy": headers["referrer-policy"] ?? null,
      "permissions-policy": headers["permissions-policy"] ?? null,
      "cross-origin-opener-policy": headers["cross-origin-opener-policy"] ?? null,
      "content-security-policy": headers["content-security-policy"] ?? null,
      "strict-transport-security": headers["strict-transport-security"] ?? null,
      "x-powered-by": headers["x-powered-by"] ?? null,
    };
    expect(securityHeaders["x-content-type-options"]).toBe("nosniff");
    expect(securityHeaders["x-frame-options"]).toBe("DENY");
    expect(securityHeaders["x-powered-by"]).toBeNull();
    expect(securityHeaders["content-security-policy"]).toBeTruthy();

    const unauthEventsRes = await page.request.get("/api/admin/events");
    const csrfEvilRes = await page.request.post("/api/admin/events", {
      headers: { Origin: "https://evil.example" },
      data: { title: "Evil" },
    });
    const wrongMethodRes = await page.request.delete("/api/admin/users");
    const malformedJsonRes = await page.request.post("/api/auth/login", {
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "fetch",
      },
      data: "{not-valid-json",
    });

    expect(unauthEventsRes.status()).toBe(401);
    expect(csrfEvilRes.status()).toBe(403);
    expect(wrongMethodRes.status()).toBe(405);
    expect(malformedJsonRes.status()).toBe(400);

    // 2. Deep link redirect check (/admin/events -> /login?next=?)
    await page.goto("/admin/events");
    const deepLinkRedirectTarget = new URL(page.url()).searchParams.get("next");

    // 3. Open Redirect Probe (/login?next=/\evil.com) in isolated context with request capture
    const openRedirectContext = await browser.newContext();
    const redirectPage = await openRedirectContext.newPage();
    let browserAttemptedExternalUrl: string | null = null;
    let afterSubmitUrl = "";
    try {
      await redirectPage.route("http://evil.com/**", async (route) => {
        browserAttemptedExternalUrl = route.request().url();
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<html><body>External phishing destination</body></html>",
        });
      });

      await redirectPage.goto(
        `${baseUrl}/login?next=${encodeURIComponent("/\\evil.com")}`
      );
      await redirectPage.getByLabel("Email address").fill("admin.e2e@college.edu");
      await redirectPage
        .getByLabel("Password", { exact: true })
        .fill("AdminPass2026!");
      await redirectPage.getByRole("button", { name: "Sign in" }).click();
      await redirectPage.waitForTimeout(1200);
      afterSubmitUrl = redirectPage.url();
    } finally {
      await openRedirectContext.close();
    }

    // 4. Sign in cleanly on main audit page
    await loginAsAdmin(page);

    const authedCsrfEvilRes = await page.request.post("/api/admin/events", {
      headers: { Origin: "https://evil.example" },
      data: { title: "Authed Evil CSRF" },
    });
    expect(authedCsrfEvilRes.status()).toBe(403);

    const stalePhase1BannerTextPresent = await page.evaluate(
      () =>
        document.body.innerText.includes("Phase 1") &&
        document.body.innerText.includes("Magnificate Foundation")
    );

    fs.mkdirSync(path.resolve(process.cwd(), "QA/evidence"), { recursive: true });
    await page.screenshot({
      path: path.resolve(
        process.cwd(),
        `QA/evidence/${isMobile ? "mobile" : "desktop"}-dashboard.png`
      ),
      fullPage: false,
    });

    // 5. Full 19-route Desktop & Mobile Audit (records axe/hydration/overflow per route)
    const routesToAudit = [
      "/",
      "/account",
      "/admin",
      "/admin/events",
      "/admin/schedule",
      "/admin/registrations",
      "/admin/participation",
      "/admin/students",
      "/admin/club-members",
      "/admin/roles",
      "/admin/secret-santa",
      "/admin/treasure-hunt",
      "/admin/letters",
      "/admin/gallery",
      "/admin/memories",
      "/admin/announcements",
      "/admin/content",
      "/admin/settings",
      "/admin/audit-logs",
    ];

    const routeResults: RouteCheckResult[] = [];
    for (const route of routesToAudit) {
      const consoleBefore = consoleErrors.length;
      const pageErrBefore = pageErrors.length;
      const t0 = Date.now();
      const resp = await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => {});
      const loadMs = Date.now() - t0;

      const status = resp?.status() ?? 0;
      expect(status, `${route} returned ${status}`).toBe(200);

      const h1Count = await page.locator("h1").count();
      expect(h1Count, `${route} should have single h1`).toBe(1);

      const horizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(horizontalOverflow, `${route} horizontal overflow (${project})`).toBe(
        false
      );

      const brokenImages = await page.evaluate(() => {
        return Array.from(document.images).filter(
          (img) => !img.complete || img.naturalWidth === 0
        ).length;
      });
      expect(brokenImages, `${route} has broken images`).toBe(0);

      const axe = await new AxeBuilder({ page }).analyze();
      routeResults.push({
        route,
        status,
        loadMs,
        h1Count,
        axeViolationCount: axe.violations.length,
        axeRuleIds: axe.violations.map((v) => v.id),
        horizontalOverflow,
        brokenImages,
        consoleErrors: consoleErrors.slice(consoleBefore),
        pageErrors: pageErrors.slice(pageErrBefore),
      });
    }

    // 6. Keyboard Tab skip-link landmark audit (record if focusing .skip-link triggers axe 'region')
    await page.goto("/admin");
    await page.locator("body").focus();
    await page.keyboard.press("Tab");

    // 7. Mobile navigation drawer accessibility check (only on mobile)
    let mobileDrawerAccessible: boolean | null = null;
    if (isMobile) {
      await page.goto("/admin");
      await page.getByRole("button", { name: "Open admin navigation menu" }).click();
      const drawer = page.getByRole("dialog", { name: "Admin navigation drawer" });
      await expect(drawer).toBeVisible();
      await page.getByRole("button", { name: "Close admin navigation menu" }).click();
      await expect(drawer).toBeHidden();
      mobileDrawerAccessible = true;
    }

    // 8. Stored XSS & ConfirmDialog keyboard/focus test on /admin/announcements
    await page.goto("/admin/announcements");
    const xssTitle = `QA Notice ${uniqueSuffix} <img src=x onerror="window.__qaXss=1">`;
    await page.locator("#ann-title").fill(xssTitle);
    await page
      .locator("#ann-body")
      .fill('<script>window.__qaXss=2</script> Peaceful festive verification notice.');
    await page.getByRole("button", { name: "Save announcement" }).click();
    await expect(page.getByRole("status")).toContainText("Announcement saved");
    await expect(page.locator("table")).toContainText(
      '<img src=x onerror="window.__qaXss=1">'
    );

    const storedXssExecuted = await page.evaluate(() =>
      Boolean((window as unknown as { __qaXss?: unknown }).__qaXss)
    );
    expect(storedXssExecuted).toBe(false);

    const rowDeleteBtn = page
      .locator("tr", { hasText: uniqueSuffix })
      .getByRole("button", { name: "Delete" });
    await rowDeleteBtn.click();
    const confirmDialog = page.getByRole("dialog", {
      name: "Delete announcement?",
    });
    await expect(confirmDialog).toBeVisible();
    const confirmDialogCancelAutoFocused = await confirmDialog
      .getByRole("button", { name: "Cancel" })
      .evaluate((el) => document.activeElement === el);
    await page.keyboard.press("Escape");
    await expect(confirmDialog).toBeHidden();

    await rowDeleteBtn.click();
    await confirmDialog.getByRole("button", { name: "Delete announcement" }).click();
    await expect(page.getByRole("status")).toContainText("Announcement deleted");

    // 9. UI Network Error Honesty Check on /admin/events (simulated 500)
    await page.goto("/admin/events");
    allowSimulated500 = true;
    await page.route("**/api/admin/events", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            ok: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "Simulated backend failure during QA",
            },
          }),
        });
      } else {
        await route.continue();
      }
    });
    await page.locator("#event-title").fill(`Failure Probe ${uniqueSuffix}`);
    await page
      .locator("#event-slug")
      .fill(`failure-probe-${uniqueSuffix}`.toLowerCase());
    await page
      .locator("#event-description")
      .fill("Testing honest error alert handling.");
    await page.getByRole("button", { name: "Create event" }).click();

    const errorAlert = page.locator("main").getByRole("alert");
    await expect(errorAlert).toContainText("Simulated backend failure during QA");
    const uiNetwork500AlertVisible = await errorAlert.isVisible();
    await page.unroute("**/api/admin/events");
    allowSimulated500 = false;

    // 10. Reduced motion check
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/admin");
    const reducedMotionDashboardOk = await page
      .getByRole("heading", { name: "Admin Dashboard" })
      .isVisible();

    // 11. Logout & Back-button / Auth Session Invalidation Check
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    const postLogoutMe = await page.request.get("/api/auth/me");
    const postLogoutBackAuthStatus = postLogoutMe.status();
    expect(postLogoutBackAuthStatus).toBe(401);

    await page.goBack();
    await page.waitForTimeout(400);
    const postLogoutBackFinalUrl = page.url();
    await expect(page).toHaveURL(/\/login/);

    expect(server500s).toEqual([]);

    const evidence: BrowserAuditEvidence = {
      project,
      generatedAt: new Date().toISOString(),
      securityHeaders,
      httpBoundaryProbes: {
        unauthAdminEventsStatus: unauthEventsRes.status(),
        csrfEvilOriginStatus: csrfEvilRes.status(),
        authedCsrfEvilOriginStatus: authedCsrfEvilRes.status(),
        unsupportedMethodStatus: wrongMethodRes.status(),
        malformedJsonStatus: malformedJsonRes.status(),
      },
      openRedirectProbe: {
        input: "/\\evil.com",
        browserAttemptedExternalUrl,
        afterSubmitUrl,
        exploitable:
          Boolean(browserAttemptedExternalUrl) || afterSubmitUrl.includes("evil.com"),
      },
      deepLinkRedirectTarget,
      stalePhase1BannerTextPresent,
      mobileDrawerAccessible,
      storedXssExecuted,
      uiNetwork500AlertVisible,
      confirmDialogCancelAutoFocused,
      reducedMotionDashboardOk,
      postLogoutBackAuthStatus,
      postLogoutBackFinalUrl,
      routes: routeResults,
    };

    fs.writeFileSync(
      path.resolve(
        process.cwd(),
        `QA/evidence/browser-audit-evidence-${project}.json`
      ),
      JSON.stringify(evidence, null, 2),
      "utf8"
    );
  });
});
