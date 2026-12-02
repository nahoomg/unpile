import { devices } from "@playwright/test";
import { expect, installClock, test, watchContext } from "./fixtures.ts";
import { cards, choose, home, LETTERS } from "./helpers.ts";

const TEST_CODE = "000G-40R4-0M30-E209-185G-R38E-1XZ3-RMHF";

test("§15.2 step 14 / AC7.2: Delete everything, after which the old keys get 401", async ({
  page,
  request,
}) => {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByTestId("intake-address")).toBeVisible();

  const signed = page.waitForRequest(
    (r) => r.url().endsWith("/api/status") && r.headers()["x-unpile-signature"] !== undefined,
  );
  await page.reload();
  const headers = (await signed).headers();

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();

  const replay = await request.get("/api/status", {
    headers: {
      "X-Unpile-Device": headers["x-unpile-device"] ?? "",
      "X-Unpile-Time": headers["x-unpile-time"] ?? "",
      "X-Unpile-Signature": headers["x-unpile-signature"] ?? "",
    },
  });
  expect(replay.status()).toBe(401);
  expect(await replay.json()).toMatchObject({ error: "unknown_device" });
});

test("AC7.3: export, delete, restore and import; another code can't open it", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await choose(page, `${LETTERS}/brightwater-bill.pdf`);
  await expect(cards(page)).toHaveCount(1);

  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Show" }).click();
  const code = ((await page.getByTestId("recovery-code").textContent()) ?? "").trim();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("unpile-backup-2026-12-20.unpile");
  const path = await file.path();

  await page.getByRole("button", { name: "Delete everything" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();

  await page.goto("/#/restore");
  await page.getByLabel("Recovery code").fill(code);
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page).toHaveURL(/#\/$/);
  await page.goto("/#/settings");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import" }).click();
  await (await chooser).setFiles(path);
  await expect(page.getByText("Backup restored.")).toBeVisible();
  await home(page);
  await expect(cards(page).filter({ hasText: "Brightwater Utilities" })).toHaveCount(1);

  const context = await browser.newContext({
    ...devices["Pixel 7"],
    baseURL: "http://127.0.0.1:8787",
    timezoneId: "Europe/Dublin",
    locale: "en-IE",
  });
  const watch = await watchContext(context);
  const other = await context.newPage();
  await installClock(other);
  await other.goto("/#/restore");
  await other.getByLabel("Recovery code").fill(TEST_CODE);
  await other.getByRole("button", { name: "Restore" }).click();
  await expect(other).toHaveURL(/#\/$/);
  await other.goto("/#/settings");
  const otherChooser = other.waitForEvent("filechooser");
  await other.getByRole("button", { name: "Import" }).click();
  await (await otherChooser).setFiles(path);
  await expect(other.getByText("This backup belongs to a different recovery code.")).toBeVisible();
  expect(watch.errors).toEqual([]);
  await context.close();
});

test("AC7.4 the privacy page covers all nine points, linked from Settings", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  const titles = await page.getByRole("heading", { level: 2 }).allTextContents();
  expect(titles).toEqual([
    "On your device",
    "On the server",
    "AI reading",
    "Email forwarding",
    "Notifications",
    "None of these",
    "Deleting",
    "Open source",
    "Who runs this instance",
  ]);
  await expect(
    page.getByText("No names, no contacts, and no letter content in plaintext."),
  ).toBeVisible();
});
