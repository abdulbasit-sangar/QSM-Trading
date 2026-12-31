import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against real frontend + backend servers with a
 * dedicated test database. Set E2E_ADMIN_NAME / E2E_ADMIN_PASSWORD (and
 * optionally E2E_ADMIN_2_NAME / E2E_ADMIN_2_PASSWORD) to a provisioned
 * administrator in that test database. Never point these at production.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    trace: "on-first-retry",
    // Optional: point at an existing Chromium instead of the downloaded one.
    ...(process.env.E2E_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
      : {}),
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
