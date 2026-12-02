// Records the sample flow as a Pixel 7-sized video, plus two screenshots for the README
// (Phase 7). Skipped unless RECORD_DEMO=1:
//   RECORD_DEMO=1 pnpm exec playwright test e2e/demo.spec.ts

import { mkdirSync, renameSync } from "node:fs";
import { devices } from "@playwright/test";
import { expect, installClock, test } from "./fixtures.ts";

test.skip(process.env.RECORD_DEMO !== "1", "Set RECORD_DEMO=1 to record the demo");

test("record the 30-second sample demo", async ({ browser }) => {
  const size = devices["Pixel 7"].viewport;
  const dir = "test-results/demo-video";
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://127.0.0.1:8787",
    timezoneId: "Europe/Dublin",
    locale: "en-IE",
    permissions: ["clipboard-read", "clipboard-write"],
    recordVideo: { dir, size },
  });
  const page = await context.newPage();
  await installClock(page);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Add a letter" }).click();
  await page.waitForTimeout(800);
  await page.getByRole("dialog").getByRole("button", { name: "Try a sample letter" }).click();
  const card = page.getByTestId("item-card");
  await expect(card).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  mkdirSync("docs/media", { recursive: true });
  await page.screenshot({ path: "docs/media/home.png" });
  await card.click();
  await page.waitForTimeout(1500);
  await page.getByTestId("field-iban").getByRole("button", { name: /IBAN/ }).click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "docs/media/highlight.png" });
  await page.getByTestId("field-iban").getByRole("button", { name: "Copy" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Add to calendar" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const video = page.video();
  await context.close();
  renameSync((await video?.path()) ?? "", "docs/media/demo.webm");
});
