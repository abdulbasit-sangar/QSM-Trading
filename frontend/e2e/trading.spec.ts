import { expect, test, type Page } from "@playwright/test";

const adminName = process.env.E2E_ADMIN_NAME;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/admin name/i).fill(adminName as string);
  await page.getByLabel(/^password/i).fill(adminPassword as string);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
}

function uniqueVin(tag: string): string {
  return `E2E${tag}${Date.now().toString().slice(-8)}`;
}

async function recordPurchase(page: Page, kind: "auction" | "local", vin: string) {
  await page.goto(kind === "auction" ? "/admin/auction-purchases" : "/admin/local-purchases");
  await page.getByRole("button", { name: /new .* purchase/i }).click();
  await page.getByLabel(/VIN/).fill(vin);
  await page.getByLabel(/^Make/).fill("Toyota");
  await page.getByLabel(/^Model/).fill("Corolla");
  await page.getByLabel(/^Year/).fill("2019");
  if (kind === "auction") {
    await page.getByLabel(/Auction House/).fill("USS Tokyo");
    await page.getByLabel(/Winning Bid Price/).fill("1000000");
    await page.getByLabel(/Auction Buyer Fee/).fill("15000");
    await page.getByLabel(/Transportation Cost/).fill("30000");
    // Total acquisition cost = 1,045,000
    await expect(page.getByLabel("Total acquisition cost")).toHaveText("¥1,045,000");
  } else {
    await page.getByLabel(/Seller Name/).fill("Tokyo Motors KK");
    await page.getByLabel(/Purchase Price/).fill("800000");
    await page.getByLabel(/Transportation Cost/).fill("20000");
    // Total acquisition cost = 820,000
    await expect(page.getByLabel("Total acquisition cost")).toHaveText("¥820,000");
  }
  await page.getByRole("button", { name: /save purchase/i }).click();
  await expect(page.getByText(vin)).toBeVisible();
}

async function recordSale(page: Page, kind: "auction" | "local", vin: string, gross: string) {
  await page.goto(kind === "auction" ? "/admin/auction-sales" : "/admin/local-sales");
  await page.getByRole("button", { name: /new .* sale/i }).click();
  await page.getByLabel(/Search Stock/).fill(vin);
  const select = page.getByLabel(/Available Vehicle/);
  await expect(select.locator("option", { hasText: vin })).toHaveCount(1);
  const value = await select.locator("option", { hasText: vin }).getAttribute("value");
  await select.selectOption(value as string);
  if (kind === "auction") {
    await page.getByLabel(/Auction House/).fill("USS Nagoya");
    await page.getByLabel(/Winning Selling Price/).fill(gross);
  } else {
    await page.getByLabel(/Buyer Name/).fill("Osaka Cars");
    await page.getByLabel(/Selling Price/).fill(gross);
  }
  await page.getByRole("button", { name: /review & save sale/i }).click();
  await page.getByRole("button", { name: /confirm sale/i }).click();
  await expect(page.getByText(vin)).toBeVisible();
}

test.describe("auction trading workflows", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!adminName || !adminPassword, "E2E admin credentials are not set");
    await signIn(page);
  });

  test("A: auction purchase → auction sale", async ({ page }) => {
    const vin = uniqueVin("A");
    await recordPurchase(page, "auction", vin);
    await recordSale(page, "auction", vin, "1400000");
    await page.goto("/admin/profit-loss");
    await expect(page.getByText(vin)).toBeVisible();
  });

  test("B: auction purchase → local sale", async ({ page }) => {
    const vin = uniqueVin("B");
    await recordPurchase(page, "auction", vin);
    await recordSale(page, "local", vin, "900000");
  });

  test("C: local purchase → auction sale", async ({ page }) => {
    const vin = uniqueVin("C");
    await recordPurchase(page, "local", vin);
    await recordSale(page, "auction", vin, "860000");
  });

  test("D: local purchase → local sale", async ({ page }) => {
    const vin = uniqueVin("D");
    await recordPurchase(page, "local", vin);
    await recordSale(page, "local", vin, "1000000");
  });

  test("duplicate VIN is rejected in the UI", async ({ page }) => {
    const vin = uniqueVin("X");
    await recordPurchase(page, "auction", vin);
    await page.getByRole("button", { name: /new .* purchase/i }).click();
    await page.getByLabel(/VIN/).fill(vin.toLowerCase());
    await page.getByLabel(/^Make/).fill("Toyota");
    await page.getByLabel(/^Model/).fill("Corolla");
    await page.getByLabel(/^Year/).fill("2019");
    await page.getByLabel(/Auction House/).fill("USS Tokyo");
    await page.getByLabel(/Winning Bid Price/).fill("500000");
    await page.getByRole("button", { name: /save purchase/i }).click();
    await expect(page.getByRole("alert")).toContainText(/already registered/i);
  });
});
