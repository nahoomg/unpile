import type { Page } from "@playwright/test";
import { apiRequests, expect, offOrigin, test } from "./fixtures.ts";

const LETTERS = "fixtures/letters";
type Files = Parameters<import("@playwright/test").FileChooser["setFiles"]>[0];

async function choose(page: Page, files: Files): Promise<void> {
  await page.getByRole("button", { name: "Add a letter" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog").getByRole("button", { name: "Choose a file" }).click();
  await (await chooser).setFiles(files);
}

async function home(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Unpile", exact: true }).click();
}

async function outbox(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open("unpile");
        open.onerror = () => {
          reject(new Error("open failed"));
        };
        open.onsuccess = () => {
          const req = open.result.transaction("outbox").objectStore("outbox").getAllKeys();
          req.onsuccess = () => {
            resolve(req.result as string[]);
            open.result.close();
          };
        };
      }),
  );
}

const cards = (page: Page) => page.getByTestId("item-card");
const found = (page: Page) => page.getByText("✓ Found in the letter", { exact: true });

test("§15.2 steps 1–7: the sample, checked fields, merging and the IBAN warning", async ({
  page,
  watch,
}) => {
  // 1. The empty state, with nothing sent to the API.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  expect(apiRequests(watch)).toEqual([]);

  // 2. AC1.1: the sample letter, read on the device in under 30 s.
  const started = Date.now();
  await page.getByRole("button", { name: "Add a letter" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Try a sample letter" }).click();
  const sample = cards(page).filter({ hasText: "Brightwater Utilities" });
  await expect(sample).toBeVisible({ timeout: 30_000 });
  const seconds = (Date.now() - started) / 1000;
  console.log(`AC1.1 sample: time to card ${seconds.toFixed(1)} s`);
  expect(seconds).toBeLessThan(30);
  await expect(sample).toContainText("€84.20");
  await expect(sample).toContainText("Due Thu 14 Jan");
  expect(apiRequests(watch)).toEqual([]);
  expect(offOrigin(watch)).toEqual([]);

  // 3. AC4.4, AC4.8: four checked fields, the IBAN's highlight, and Copy.
  await sample.click();
  await expect(found(page)).toHaveCount(4);
  await expect(page.getByText("Sample letter. It uses a saved AI reading")).toBeVisible();
  const iban = page.getByTestId("field-iban");
  await iban.getByRole("button", { name: /IBAN/ }).click();
  await expect(page.getByTestId("highlight").first()).toBeVisible();
  await expect(page.getByTestId("highlight").first()).toBeInViewport();
  await iban.getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("IE29AIBK93115212345678");
  await page.getByTestId("field-amount").getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("84.20");
  await page.getByTestId("field-reference").getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("4471-0093");
  expect(apiRequests(watch)).toEqual([]);

  // 4. Delete the sample item.
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();

  // 5. AC1.2, AC2.1: the first own letter registers the device and is checked by the AI.
  const devices = page.waitForResponse((r) => r.url().endsWith("/api/devices"));
  const extract = page.waitForResponse((r) => r.url().endsWith("/api/extract"));
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  expect((await devices).status()).toBe(201);
  expect((await extract).status()).toBe(200);
  await expect(cards(page)).toHaveCount(1);
  await cards(page).click();
  await expect(found(page)).toHaveCount(4);
  await home(page);

  // 6. AC4.5: the reminder merges into the bill.
  await choose(page, `${LETTERS}/brightwater-reminder.pdf`);
  await expect(cards(page).filter({ hasText: "2 letters" })).toHaveCount(1);
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Due Thu 28 Jan");
  await cards(page).click();
  await expect(page.getByText("Due date changed from 14 Jan to 28 Jan")).toBeVisible();
  await home(page);

  // 7. AC4.6: the new-bank letter is a separate item with a warning.
  await choose(page, `${LETTERS}/brightwater-new-bank.pdf`);
  await expect(cards(page)).toHaveCount(2);
  await cards(page).filter({ hasText: "€126.50" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "asked you to pay a different account before (ending 5678)",
  );
});

test("§15.2 step 11 / AC3.8: private mode reads on the device only", async ({ page, watch }) => {
  await page.goto("/#/settings");
  await page.getByLabel("Private mode").check();
  await home(page);
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  const card = cards(page);
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Read on this device");
  await card.click();
  await expect(page.getByText("Suggested", { exact: true }).first()).toBeVisible();
  expect(watch.requests.filter((u) => u.includes("/api/extract"))).toEqual([]);
  await page.goto("/#/settings");
  await page.getByLabel("Private mode").uncheck();
});

test("§15.2 step 12 / AC3.5: a paused AI falls back to the device and the outbox", async ({
  page,
  watch,
}) => {
  watch.expectedHttpErrors.push(/\/api\/extract$/);
  await page.route("**/api/extract", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "budget_exhausted",
        message: "AI reading is paused for today.",
        retryAfter: 3600,
      }),
    }),
  );
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.png`);
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("AI reading is paused for today.")).toBeVisible({ timeout: 60_000 });
  await expect(cards(page)).toContainText("Read on this device");
  expect(await outbox(page)).toHaveLength(1);
});

test("AC4.9 renders a hostile summary as literal text", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (d) => {
    dialogs++;
    void d.dismiss();
  });
  await page.route("**/api/extract", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          language: "en",
          documentType: "bill",
          summary: "<img src=x onerror=alert(1)>",
          actions: [{ kind: "reply", title: "<b>Reply</b> now" }],
        },
        usage: { inputTokens: 0, outputTokens: 0 },
      }),
    }),
  );
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  await cards(page).click();
  await expect(page.getByTestId("summary")).toHaveText("<img src=x onerror=alert(1)>");
  await expect(page.getByRole("heading", { name: "<b>Reply</b> now" })).toBeVisible();
  expect(await page.locator("main img[src='x']").count()).toBe(0);
  expect(dialogs).toBe(0);
});
