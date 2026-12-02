import { devices, type Page } from "@playwright/test";
import { expect, installClock, offOrigin, sendMail, test, watchContext } from "./fixtures.ts";

const cards = (page: Page) => page.getByTestId("item-card");

async function turnOnEmail(page: Page): Promise<string> {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Turn on" }).click();
  const address = ((await page.getByTestId("intake-address").textContent()) ?? "").trim();
  expect(address).toMatch(/^[0-9a-hjkmnp-tv-z]{10}@in\.unpile\.test$/);
  return address;
}

test("§15.2 step 8 / AC5.1, AC5.2: a forwarded invoice becomes an item", async ({ page }) => {
  const address = await turnOnEmail(page);
  expect(await sendMail("fixtures/mail/lakeside-invoice.eml", address)).toEqual({
    code: 0,
    output: "accepted",
  });
  await page.getByRole("link", { name: "Unpile", exact: true }).click();
  const deleted = page.waitForResponse(
    (r) => /\/api\/mail\/[0-9a-f-]{36}$/.test(r.url()) && r.request().method() === "DELETE",
  );
  await page.getByRole("button", { name: "Check mail" }).click();
  expect((await deleted).status()).toBe(204);
  const card = cards(page).filter({ hasText: "Lakeside Internet GmbH" });
  await expect(card).toContainText("€39.99");
  await expect(card).toContainText("Due Tue 5 Jan");

  const list = page.waitForResponse(
    (r) => r.url().endsWith("/api/mail") && r.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Check mail" }).click();
  expect(await (await list).json()).toEqual({ mail: [] });
});

test("AC5.3 send-mail to an unknown address is rejected", async () => {
  expect(await sendMail("fixtures/mail/lakeside-invoice.eml", "nobody0000@in.unpile.test")).toEqual(
    {
      code: 1,
      output: "rejected: Unknown address",
    },
  );
});

test("§15.2 step 13 / AC1.6, AC5.4: restore on a new browser, then import HTML-only mail", async ({
  page,
  browser,
}) => {
  const address = await turnOnEmail(page);
  await page.getByRole("button", { name: "Show" }).click();
  const code = ((await page.getByTestId("recovery-code").textContent()) ?? "").trim();
  expect(await sendMail("fixtures/mail/html-only.eml", address)).toEqual({
    code: 0,
    output: "accepted",
  });

  const context = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://127.0.0.1:8787",
    timezoneId: "Europe/Dublin",
    locale: "en-IE",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const watch = await watchContext(context);
  const fresh = await context.newPage();
  await installClock(fresh);
  await fresh.goto("/#/restore");
  await fresh.getByLabel("Recovery code").fill(code.toLowerCase().replace(/-/g, " "));
  await fresh.getByRole("button", { name: "Restore" }).click();

  const harbor = cards(fresh).filter({ hasText: "Harbor Dental" });
  await expect(harbor).toBeVisible();
  await expect(harbor).toContainText("Due Tue 12 Jan");
  await fresh.goto("/#/settings");
  await expect(fresh.getByTestId("intake-address")).toHaveText(address);

  expect(watch.requests.filter((u) => u.includes("tracker.invalid"))).toEqual([]);
  expect(offOrigin(watch)).toEqual([]);
  expect(watch.errors).toEqual([]);
  await context.close();
});
