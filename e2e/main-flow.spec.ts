// SPEC §15.2: the whole MVP in one run, on one device and then a restored one.

import { devices } from "@playwright/test";
import {
  apiRequests,
  expect,
  hexOf,
  installClock,
  offOrigin,
  sendMail,
  stubPush,
  test,
  testReminders,
  watchContext,
} from "./fixtures.ts";
import { cards, choose, deviceId, home, itemIdFromUrl, LETTERS } from "./helpers.ts";

test("§15.2 main flow, steps 1–14", async ({ page, context, request, browser, watch }) => {
  test.setTimeout(300_000);
  const stub = await stubPush(context);
  const found = page.getByText("✓ Found in the letter", { exact: true });

  // 1. The empty state, and nothing sent to the API.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  expect(apiRequests(watch)).toEqual([]);

  // 2. AC1.1: the sample letter within 30 s, with no API request and nothing off the origin.
  const started = Date.now();
  await page.getByRole("button", { name: "Add a letter" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Try a sample letter" }).click();
  const sample = cards(page).filter({ hasText: "Brightwater Utilities" });
  await expect(sample).toBeVisible({ timeout: 30_000 });
  expect(Date.now() - started).toBeLessThan(30_000);
  await expect(sample).toContainText("€84.20");
  await expect(sample).toContainText("Due Thu 14 Jan");
  expect(apiRequests(watch)).toEqual([]);
  expect(offOrigin(watch)).toEqual([]);

  // 3. AC4.4, AC4.8: four checked fields, the IBAN's highlight, and Copy.
  await sample.click();
  await expect(found).toHaveCount(4);
  await page.getByTestId("field-iban").getByRole("button", { name: /IBAN/ }).click();
  await expect(page.getByTestId("highlight").first()).toBeVisible();
  await page.getByTestId("field-iban").getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("IE29AIBK93115212345678");

  // 4. Delete the sample item.
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();

  // 5. AC1.2, AC2.1: the bill PDF registers the device and is checked.
  const registered = page.waitForResponse((r) => r.url().endsWith("/api/devices"));
  const extracted = page.waitForResponse((r) => r.url().endsWith("/api/extract"));
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  expect((await registered).status()).toBe(201);
  expect((await extracted).status()).toBe(200);
  await cards(page).click();
  await expect(found).toHaveCount(4);
  await home(page);

  // 6. AC4.5: the reminder merges into the bill.
  await choose(page, `${LETTERS}/brightwater-reminder.pdf`);
  await expect(cards(page).filter({ hasText: "2 letters" })).toHaveCount(1);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Due Thu 28 Jan");

  // 7. AC4.6: the new-bank letter, with the warning.
  await choose(page, `${LETTERS}/brightwater-new-bank.pdf`);
  await expect(cards(page)).toHaveCount(2);
  await cards(page).filter({ hasText: "€126.50" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "asked you to pay a different account before (ending 5678)",
  );

  // 8. AC5.1, AC5.2: email intake.
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Turn on" }).click();
  const address = ((await page.getByTestId("intake-address").textContent()) ?? "").trim();
  expect(await sendMail("fixtures/mail/lakeside-invoice.eml", address)).toEqual({
    code: 0,
    output: "accepted",
  });
  await home(page);
  await page.getByRole("button", { name: "Check mail" }).click();
  const lakeside = cards(page).filter({ hasText: "Lakeside Internet GmbH" });
  await expect(lakeside).toContainText("€39.99");
  await expect(lakeside).toContainText("Due Tue 5 Jan");
  const list = page.waitForResponse((r) => r.url().endsWith("/api/mail"));
  await page.getByRole("button", { name: "Check mail" }).click();
  expect(await (await list).json()).toEqual({ mail: [] });

  // 9. AC6.6: Add to calendar.
  await lakeside.click();
  const lakesideId = itemIdFromUrl(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("unpile-pay-lakeside-internet-gmbh.ics");

  // 10. AC6.5: notifications and an encrypted reminder.
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Enable notifications" }).click();
  await expect(page.getByText("Notifications are on.")).toBeVisible();
  await page.goto(`/#/item/${lakesideId}`);
  await page.getByRole("button", { name: "Remind me" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "3 days before" }).click();
  await expect(page.getByRole("dialog").getByText(/^Reminder set for/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const me = await deviceId(page);
  const reminder = (await testReminders(request)).find(
    (r) => r.deviceId === me && r.id === `due-${lakesideId}-3`,
  );
  expect(reminder?.sendAt).toBe(1798880400);
  expect(reminder?.payloadHex).not.toContain(hexOf("Lakeside"));
  expect(stub.open(reminder?.payloadHex ?? "")).toMatchObject({ kind: "due" });

  // 11. AC3.8: private mode.
  await page.goto("/#/settings");
  await page.getByLabel("Private mode").check();
  await home(page);
  await expect(cards(page)).toHaveCount(3);
  const before = watch.requests.filter((u) => u.endsWith("/api/extract")).length;
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  await expect(cards(page)).toHaveCount(4);
  expect(watch.requests.filter((u) => u.endsWith("/api/extract"))).toHaveLength(before);
  await expect(cards(page).filter({ hasText: "Read on this device" })).toHaveCount(1);
  await page.goto("/#/settings");
  await page.getByLabel("Private mode").uncheck();
  await home(page);

  // 12. AC3.5: a paused AI falls back to the device and the outbox.
  watch.expectedHttpErrors.push(/\/api\/extract$/);
  await page.route("**/api/extract", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "budget_exhausted", message: "Paused.", retryAfter: 3600 }),
    }),
  );
  await choose(page, `${LETTERS}/brightwater-bill.png`);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("AI reading is paused for today.")).toBeVisible({ timeout: 60_000 });
  await expect(cards(page).filter({ hasText: "Read on this device" })).toHaveCount(2);
  await page.unroute("**/api/extract");

  // 13. AC1.6, AC5.4: restore on a new browser, then import HTML-only mail.
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Show" }).click();
  const code = ((await page.getByTestId("recovery-code").textContent()) ?? "").trim();
  expect((await sendMail("fixtures/mail/html-only.eml", address)).output).toBe("accepted");
  const second = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://127.0.0.1:8787",
    timezoneId: "Europe/Dublin",
    locale: "en-IE",
  });
  const watch2 = await watchContext(second);
  const restored = await second.newPage();
  await installClock(restored);
  await restored.goto("/#/restore");
  await restored.getByLabel("Recovery code").fill(code);
  await restored.getByRole("button", { name: "Restore" }).click();
  const harbor = cards(restored).filter({ hasText: "Harbor Dental" });
  await expect(harbor).toBeVisible();
  await expect(harbor).toContainText("Due Tue 12 Jan");
  const signed = restored.waitForRequest(
    (r) => r.url().endsWith("/api/status") && r.headers()["x-unpile-signature"] !== undefined,
  );
  await restored.goto("/#/settings");
  await expect(restored.getByTestId("intake-address")).toHaveText(address);
  const headers = (await signed).headers();
  expect(watch2.requests.filter((u) => u.includes("tracker.invalid"))).toEqual([]);

  // 14. AC7.2: Delete everything; the old keys then get 401.
  await restored.getByRole("button", { name: "Delete everything" }).click();
  await restored.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(restored.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  const replay = await request.get("/api/status", {
    headers: {
      "X-Unpile-Device": headers["x-unpile-device"] ?? "",
      "X-Unpile-Time": headers["x-unpile-time"] ?? "",
      "X-Unpile-Signature": headers["x-unpile-signature"] ?? "",
    },
  });
  expect(replay.status()).toBe(401);
  expect(watch2.errors).toEqual([]);
  await second.close();
});
