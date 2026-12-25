import { test, expect, type Page } from "@playwright/test";

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 20_000,
  });
}

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, serverErrors };
}

test.describe("01 - Authentication, RBAC & All 24 Module Pages", () => {
  test("Invalid credentials show error and unauthenticated access redirects", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    await page.locator('input[name="email"]').fill("priya@sunsetbistro.local");
    await page.locator('input[name="password"]').fill("WrongPass123!");
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(
      page.getByText(/invalid email or password|invalid credentials/i)
    ).toBeVisible();
  });

  test("Restaurant Owner can visit all 21 owner modules without errors or overflow", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorListeners(page);
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");

    const ownerRoutes = [
      "/dashboard",
      "/categories",
      "/menu-items",
      "/tables",
      "/orders",
      "/kitchen",
      "/billing",
      "/customers",
      "/vendors",
      "/purchases",
      "/staff",
      "/shifts",
      "/reports",
      "/notifications",
      "/announcements",
      "/activity",
      "/subscription",
      "/settings",
      "/branches",
      "/inventory",
      "/pos",
    ];

    for (const route of ownerRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      await expect(page).not.toHaveURL(/\/login/);
      const bodyText = await page.locator("body").innerText();
      expect(bodyText.trim().length).toBeGreaterThan(20);
      expect(bodyText).not.toMatch(
        /Application error|Internal Server Error|Unable to reach MongoDB/i
      );

      // Check desktop horizontal overflow
      const hasOverflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 2
        );
      });
      expect(hasOverflow, `Horizontal overflow on ${route}`).toBe(false);
    }

    expect(errors.pageErrors, "Uncaught page errors").toEqual([]);
    expect(errors.serverErrors, "HTTP 5xx responses").toEqual([]);
    expect(errors.consoleErrors, "Console errors").toEqual([]);
  });

  test("Restaurant Owner cannot access Super Admin console", async ({
    page,
  }) => {
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");
    await page.goto("/admin/restaurants", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText(/forbidden|permission|unauthorized|access denied/i).first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test("Super Admin can access all Super Admin console pages + 10x /admin/dashboard stability", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = attachErrorListeners(page);
    await loginAs(page, "admin@dineflow.local", "Demo@12345");

    for (let i = 0; i < 10; i++) {
      const res = await page.goto("/admin/dashboard", {
        waitUntil: "domcontentloaded",
      });
      expect(res?.status(), `Attempt ${i + 1} status`).toBe(200);
      await expect(page.locator("body")).toContainText(/dashboard|restaurants|revenue/i);
    }

    const adminRoutes = [
      "/admin/restaurants",
      "/admin/users",
      "/admin/plans",
      "/admin/subscriptions",
      "/admin/revenue",
      "/admin/reports",
      "/admin/audit",
      "/admin/settings",
      "/admin/system",
    ];

    for (const route of adminRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      await expect(page).not.toHaveURL(/\/login/);
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(
        /Application error|Internal Server Error|Unable to reach MongoDB/i
      );
    }

    expect(errors.pageErrors).toEqual([]);
    expect(errors.serverErrors).toEqual([]);
    expect(errors.consoleErrors).toEqual([]);
  });
});
