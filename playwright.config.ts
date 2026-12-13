import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://127.0.0.1:8787",
    timezoneId: "Europe/Dublin",
    locale: "en-IE",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm --filter @unpile/web run build && node scripts/worker-dev.ts --e2e",
    url: "http://127.0.0.1:8787/api/health",
    timeout: 240_000,
    reuseExistingServer: false,
  },
});
