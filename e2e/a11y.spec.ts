// AC7.5: no serious or critical axe violations on the main screens.

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { cards } from "./helpers.ts";

async function serious(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("AC7.5 Home, Item, Settings and Privacy have no serious axe violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  expect(await serious(page), "Home, empty").toEqual([]);

  await page.getByRole("button", { name: "Add a letter" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Try a sample letter" }).click();
  await expect(cards(page)).toHaveCount(1, { timeout: 30_000 });
  expect(await serious(page), "Home, with items").toEqual([]);

  await cards(page).click();
  await expect(page.getByText("✓ Found in the letter").first()).toBeVisible();
  await page.getByTestId("field-iban").getByRole("button", { name: /IBAN/ }).click();
  expect(await serious(page), "Item").toEqual([]);

  await page.goto("/#/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  expect(await serious(page), "Settings").toEqual([]);

  await page.goto("/#/privacy");
  await expect(page.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();
  expect(await serious(page), "Privacy").toEqual([]);
});
