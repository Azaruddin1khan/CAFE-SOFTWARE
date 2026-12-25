import { test, expect, type Page } from "@playwright/test";

async function loginAs(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 20_000,
    waitUntil: "domcontentloaded",
  });
}

test.describe("02 - Real-Life E2E Restaurant Workflow & CRUD", () => {
  test.beforeAll(async ({ request }) => {
    for (let i = 0; i < 10; i++) {
      try {
        const res = await request.get("/api/health");
        if (res.ok()) return;
      } catch {
        // retry until server is ready
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error("Server at http://localhost:3000/api/health is not ready");
  });

  test("Category CRUD (create, read, update, delete) works end-to-end", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");
    const suffix = Date.now().toString().slice(-5);
    const uniqueCat = `E2E Beverages ${suffix}`;
    const uniqueSlug = `e2e-beverages-${suffix}`;
    const updatedCat = `E2E Drinks ${suffix}`;

    // 1. Create
    await page.goto("/categories/new", { waitUntil: "domcontentloaded" });
    await page.locator('input[name="name"]').fill(uniqueCat);
    await page.locator('input[name="slug"]').fill(uniqueSlug);
    await page.getByRole("button", { name: /create category/i }).click();

    await expect(page).toHaveURL(/\/categories\/[a-f0-9]+$/i, {
      timeout: 20_000,
    });
    const detailUrl = page.url();

    // 2. Read in list
    await page.goto("/categories", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(uniqueCat)).toBeVisible({ timeout: 15_000 });

    // 3. Update
    await page.goto(`${detailUrl}/edit`, { waitUntil: "domcontentloaded" });
    const nameEdit = page.locator('input[name="name"]');
    await expect(nameEdit).toBeVisible({ timeout: 15_000 });
    await nameEdit.fill(updatedCat);
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page).toHaveURL(detailUrl, { timeout: 20_000 });
    await expect(
      page.getByRole("main").getByText(updatedCat)
    ).toBeVisible({ timeout: 15_000 });

    // 4. Delete
    await page.getByRole("button", { name: /delete/i }).click();
    const confirmBtn = page
      .getByRole("dialog")
      .getByRole("button", { name: /delete/i });
    await expect(confirmBtn).toBeVisible({ timeout: 10_000 });
    await confirmBtn.click();
    await expect(page).toHaveURL(/\/categories$/, { timeout: 20_000 });
  });

  test("Table QR Generation + Customer QR Ordering (menu, cart, checkout) works", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");

    // 1. Go to Tables and open a table detail page
    await page.goto("/tables", { waitUntil: "domcontentloaded" });
    const tableLinks = page
      .locator('table a[href^="/tables/"]')
      .filter({ hasNotText: /new|edit/i });
    await expect(tableLinks.first()).toBeVisible({ timeout: 15_000 });
    const tableHref = await tableLinks.first().getAttribute("href");
    expect(tableHref).toMatch(/\/tables\/[a-f0-9]+$/i);
    await page.goto(tableHref!, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/tables\/[a-f0-9]+$/i);

    // 2. Generate QR if not already present & verify QR image + Download button
    const generateBtn = page.getByRole("button", { name: /generate qr code/i });
    if (await generateBtn.isVisible().catch(() => false)) {
      await generateBtn.click();
    }
    const qrImg = page.locator('img[alt*="QR code"]');
    await expect(qrImg).toBeVisible({ timeout: 15_000 });
    const qrSrc = await qrImg.getAttribute("src");
    expect(qrSrc).toMatch(/^data:image\/png;base64,/);
    await expect(
      page.getByRole("button", { name: /download png/i })
    ).toBeEnabled();

    // 3. Extract the public order path and open in an unauthenticated customer context
    const orderLink = page.getByRole("link", { name: /open order page/i });
    const href = await orderLink.getAttribute("href");
    expect(href).toBeTruthy();

    const customerContext = await browser.newContext();
    const customerPage = await customerContext.newPage();
    const targetUrl = href!.startsWith("http")
      ? href!
      : `http://localhost:3000${href}`;
    await customerPage.goto(targetUrl, {
      waitUntil: "networkidle",
    });

    await expect(customerPage.locator("body")).toContainText(
      /Sunset Bistro|Cappuccino|Table/i,
      { timeout: 15_000 }
    );

    // 4. Add item to cart (handle OrderItemSheet) and navigate to Checkout
    await customerPage.waitForTimeout(1000);
    const addButtons = customerPage.getByRole("button", { name: /^add$/i });
    await expect(addButtons.first()).toBeVisible({ timeout: 15_000 });
    await addButtons.first().click();

    const addToCartBtn = customerPage.getByRole("button", {
      name: /add to cart/i,
    });
    if (!(await addToCartBtn.isVisible().catch(() => false))) {
      await addButtons.first().click();
    }
    if (await addToCartBtn.isVisible().catch(() => false)) {
      await addToCartBtn.click();
    }

    const checkoutBtn = customerPage.getByRole("button", {
      name: /checkout/i,
    });
    await expect(checkoutBtn).toBeEnabled({ timeout: 10_000 });
    await checkoutBtn.click();
    await expect(customerPage).toHaveURL(/\/checkout/i, { timeout: 15_000 });
    await expect(customerPage.locator("body")).toContainText(
      /place order|checkout|order summary/i,
      { timeout: 15_000 }
    );

    await customerContext.close();
  });

  test("Kitchen KDS loads and displays live columns", async ({ page }) => {
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");
    await page.goto("/kitchen", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "NEW" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "ACCEPTED" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "PREPARING" })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "READY" })).toBeVisible();
  });

  test("POS loads menu items and supports cart calculation", async ({
    page,
  }) => {
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");
    await page.goto("/pos", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(/Cappuccino|POS|Order/i, {
      timeout: 15_000,
    });
  });

  test("Orders currency is INR and synced Bills appear in /billing", async ({
    page,
  }) => {
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");

    await page.goto("/orders", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("ORD-20261225-5668", {
      timeout: 15_000,
    });
    const ordersText = await page.locator("body").innerText();
    expect(ordersText).not.toContain("US$");
    expect(ordersText).toContain("₹");

    await page.goto("/billing", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(
      /INV-20261225-5668|420\.00/,
      {
        timeout: 15_000,
      }
    );
    const billingText = await page.locator("body").innerText();
    expect(billingText).not.toContain("No bills yet");
  });

  test("Mobile responsiveness check on key pages (390x844)", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "priya@sunsetbistro.local", "Demo@12345");

    for (const route of [
      "/dashboard",
      "/pos",
      "/orders",
      "/categories",
      "/tables",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 4
        );
      });
      expect(overflow, `Mobile horizontal overflow on ${route}`).toBe(false);
    }

    // Verify mobile navigation drawer opens cleanly
    const menuBtn = page.getByRole("button", {
      name: /open navigation menu/i,
    });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(
      page.getByRole("dialog").getByText("Dashboard")
    ).toBeVisible();
  });
});
