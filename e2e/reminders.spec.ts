import { readFileSync } from "node:fs";
import { expect, hexOf, stubPush, test, testReminders } from "./fixtures.ts";
import { cards, choose, deviceId, home, itemIdFromUrl, LETTERS } from "./helpers.ts";

test("§15.2 step 9 / AC6.6: Add to calendar downloads the item's .ics", async ({ page }) => {
  await page.goto("/");
  await choose(page, `${LETTERS}/lakeside-invoice.pdf`);
  await cards(page).filter({ hasText: "Lakeside Internet GmbH" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("unpile-pay-lakeside-internet-gmbh.ics");
  const text = readFileSync(await file.path(), "utf8");
  expect(text).toContain("DTSTART;VALUE=DATE:20270105\r\n");
  expect(text).toContain("TRIGGER:-P2DT15H\r\n");
});

test("§15.2 step 10 / AC6.5, AC6.7: encrypted reminders and the weekly digest", async ({
  page,
  context,
  request,
}) => {
  const stub = await stubPush(context);
  await page.goto("/");
  await choose(page, `${LETTERS}/lakeside-invoice.pdf`);
  await expect(cards(page)).toHaveCount(1);
  await choose(page, `${LETTERS}/brightwater-new-bank.pdf`);
  await expect(cards(page)).toHaveCount(2);

  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Enable notifications" }).click();
  await expect(page.getByText("Notifications are on.")).toBeVisible();

  await home(page);
  await cards(page).filter({ hasText: "Lakeside Internet GmbH" }).click();
  const itemId = itemIdFromUrl(page);
  await page.getByRole("button", { name: "Remind me" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "3 days before" }).click();
  await expect(page.getByRole("dialog").getByText(/^Reminder set for/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  const me = await deviceId(page);
  const mine = async () => (await testReminders(request)).filter((r) => r.deviceId === me);

  const due = (await mine()).find((r) => r.id === `due-${itemId}-3`);
  expect(due?.sendAt).toBe(1798880400);
  expect(due?.payloadHex).not.toContain(hexOf("Lakeside"));
  expect(stub.open(due?.payloadHex ?? "")).toMatchObject({
    kind: "due",
    title: "Due in 3 days: Lakeside Internet GmbH",
    itemId,
  });

  const digests = (await mine()).filter((r) => r.id.startsWith("digest-"));
  expect(digests.map((r) => r.id)).toEqual(["digest-2027-W01"]);
  expect(digests[0]?.sendAt).toBe(1798999200);
  expect(stub.open(digests[0]?.payloadHex ?? "")).toMatchObject({
    kind: "digest",
    title: "This week: 2 things due",
  });

  await page.getByRole("button", { name: "Mark done" }).click();
  await expect
    .poll(async () => {
      const digest = (await mine()).find((r) => r.id === "digest-2027-W01");
      return digest === undefined
        ? null
        : (stub.open(digest.payloadHex) as { title: string }).title;
    })
    .toBe("This week: 1 thing due");
  expect((await mine()).some((r) => r.id === `due-${itemId}-3`)).toBe(false);
});
