import { expect, test } from "@playwright/test";

const adminName = process.env.E2E_ADMIN_NAME;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
const admin2Name = process.env.E2E_ADMIN_2_NAME;
const admin2Password = process.env.E2E_ADMIN_2_PASSWORD;

test.describe("admin authentication", () => {
  test("unauthenticated visitors cannot access the dashboard", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  });

  test("invalid credentials are rejected", async ({ page }) => {
    test.skip(!adminName, "E2E_ADMIN_NAME is not set");
    await page.goto("/login");
    await page.getByLabel(/admin name/i).fill(adminName as string);
    await page.getByLabel(/^password/i).fill("Wrong!Password1");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page.getByRole("alert")).toContainText("Invalid admin name or password");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("administrator can sign in, see their identity, and sign out", async ({ page }) => {
    test.skip(!adminName || !adminPassword, "E2E admin credentials are not set");
    await page.goto("/login");
    await page.getByLabel(/admin name/i).fill(adminName as string);
    await page.getByLabel(/^password/i).fill(adminPassword as string);
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await expect(page.getByText(adminName as string).first()).toBeVisible();

    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("second administrator sees their own identity", async ({ page }) => {
    test.skip(!admin2Name || !admin2Password, "E2E second admin credentials are not set");
    await page.goto("/login");
    await page.getByLabel(/admin name/i).fill(admin2Name as string);
    await page.getByLabel(/^password/i).fill(admin2Password as string);
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await expect(page.getByText(admin2Name as string).first()).toBeVisible();
  });

  test("direct API requests cannot bypass authentication", async ({ request }) => {
    const apiBase = process.env.E2E_API_BASE_URL ?? "http://localhost:5000/api/v1";
    const response = await request.get(`${apiBase}/auth/me`);
    expect(response.status()).toBe(401);
  });
});
