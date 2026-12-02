// AC7.6: after the first load the app opens offline, shows items, reads a photo in basic mode,
// and finishes the extraction once it's back online.

import { expect, test } from "./fixtures.ts";
import { cards, choose, LETTERS } from "./helpers.ts";

test("AC7.6 works offline after the first load", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Read one photo online, so the OCR engine and both languages are cached.
  await choose(page, `${LETTERS}/brightwater-bill.png`);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(cards(page)).toHaveCount(1, { timeout: 60_000 });
  await page.reload();
  await expect(cards(page)).toHaveCount(1);

  await context.setOffline(true);
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText("You're offline.")).toBeVisible();

  await choose(page, `${LETTERS}/brightwater-bill.png`);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  const offlineCard = cards(page).filter({ hasText: "Read on this device" });
  await expect(offlineCard).toHaveCount(1, { timeout: 60_000 });

  const extracted = page.waitForResponse((r) => r.url().endsWith("/api/extract"));
  await context.setOffline(false);
  expect((await extracted).status()).toBe(200);
  await expect(cards(page).filter({ hasText: "Read on this device" })).toHaveCount(0);
  await expect(cards(page)).toHaveCount(2);
});
