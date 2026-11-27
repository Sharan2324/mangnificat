import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Phase 1 Foundation End-to-End Flows", () => {
  test("redirects unauthenticated visitors from protected routes and passes accessibility checks on public pages", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Santa's Christmas Journey/i })
    ).toBeVisible();

    const homeAxe = await new AxeBuilder({ page }).analyze();
    expect(homeAxe.violations).toEqual([]);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    for (const protectedPath of ["/admin", "/member", "/account"]) {
      await page.goto(protectedPath);
      const slug = protectedPath.slice(1);
      await expect(page).toHaveURL(
        new RegExp(`/login\\?next=(?:%2F|\\/)${slug}$`)
      );
    }

    const removedStudentRes = await page.goto("/student");
    expect(removedStudentRes?.status()).toBe(404);

    await page.goto("/login");
    const loginAxe = await new AxeBuilder({ page }).analyze();
    expect(loginAxe.violations).toEqual([]);
  });

  test("completes admin login -> controlled student invitation -> acceptance -> student login -> unauthorized rejection -> logout", async ({
    page,
  }, testInfo) => {
    const uniqueSuffix = `${testInfo.project.name}-${Date.now()}`;
    const invitedEmail = `student.${uniqueSuffix}@college.edu`;

    // 1. Admin authentication
    await page.goto("/login");
    await page.getByLabel("Email address").fill("admin.e2e@college.edu");
    await page.getByLabel("Password", { exact: true }).fill("AdminPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/admin$/);
    await expect(
      page.getByRole("heading", { name: "Admin Dashboard" })
    ).toBeVisible();

    // 2. Admin creates controlled student invitation
    await page.getByLabel("Invitee email").fill(invitedEmail);
    await page.getByLabel("Invitee name (optional)").fill("Festive Student");
    await page.getByRole("radio", { name: "Student" }).check();
    await page.getByRole("button", { name: "Issue invitation" }).click();

    await expect(
      page.locator('[role="status"]', { hasText: invitedEmail })
    ).toBeVisible();

    // Retrieve invite link using authenticated admin test-only mailbox endpoint
    const deliveryRes = await page.request.get(
      `/api/test/invitations?email=${encodeURIComponent(invitedEmail)}`
    );
    expect(deliveryRes.ok()).toBe(true);
    const deliveryJson = await deliveryRes.json();
    const acceptPath = deliveryJson.data.deliveries[0].acceptPath as string;
    expect(acceptPath).toContain("/invite?token=");

    // 3. Logout admin before student accepts invitation
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // 4. Student accepts invitation
    await page.goto(acceptPath);
    await expect(
      page.getByRole("heading", { name: "Complete account setup" })
    ).toBeVisible();

    const inviteAxe = await new AxeBuilder({ page }).analyze();
    expect(inviteAxe.violations).toEqual([]);

    await page.getByLabel("Full name").fill("Festive Student");
    await page.getByLabel("Student ID (optional)").fill(`MCA-${uniqueSuffix}`);
    await page.getByLabel("Department (optional)").fill("MCA");
    await page.getByLabel("Create password").fill("StudentPass2026!");
    await page.getByRole("button", { name: "Activate account" }).click();

    await expect(page.getByRole("status")).toContainText("Account activated");

    // Reusing the same invitation link must fail
    await page.goto(acceptPath);
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "already been accepted"
    );

    // 5. Invited non-admin account signs in -> lands on public homepage (no /student portal)
    await page.goto("/login");
    await page.getByLabel("Email address").fill(invitedEmail);
    await page.getByLabel("Password", { exact: true }).fill("StudentPass2026!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.locator("header").getByRole("link", { name: "Student", exact: true })
    ).toHaveCount(0);

    // 6. Protected route /account works for authenticated session
    await page.goto("/account");
    await expect(
      page.getByRole("heading", { name: "Account Session" })
    ).toBeVisible();
    await expect(page.locator("main")).toContainText("STUDENT");

    // 7. Unauthorized access rejection: student cannot access /admin or /member
    await page.goto("/admin");
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Access denied"
    );

    await page.goto("/member");
    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Access denied"
    );

    // Also verify backend API rejects student admin calls
    const adminApiRes = await page.request.get("/api/admin/users");
    expect(adminApiRes.status()).toBe(403);

    // 8. Logs out and protected routes reject while /student stays removed
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    const studentAfterLogoutRes = await page.goto("/student");
    expect(studentAfterLogoutRes?.status()).toBe(404);
  });
});
