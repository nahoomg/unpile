import { expect, hexOf, stubPush, test, testReminders } from "./fixtures.ts";

test("Enable notifications registers the device and uploads the endpoint", async ({
  page,
  context,
  request,
}) => {
  const stub = await stubPush(context);
  await page.goto("/#/settings");
  const devices = page.waitForResponse(
    (res) => res.url().endsWith("/api/devices") && res.request().method() === "POST",
  );
  const push = page.waitForResponse(
    (res) => res.url().endsWith("/api/push") && res.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Enable notifications" }).click();
  expect((await devices).status()).toBe(201);
  const pushRes = await push;
  expect(pushRes.status()).toBe(204);
  const sent = pushRes.request().postDataJSON() as Record<string, unknown>;
  expect(Object.keys(sent).sort()).toEqual(["endpoint", "newMailPayload"]);
  expect(sent.endpoint).toBe(stub.endpoint);
  expect(stub.open(Buffer.from(String(sent.newMailPayload), "base64url").toString("hex"))).toEqual({
    v: 1,
    kind: "mail",
    title: "New mail in Unpile",
    body: "Open Unpile to read it.",
    tag: "mail",
  });
  await expect(page.getByText("Notifications are on.")).toBeVisible();

  await page.getByRole("button", { name: "Send a test notification" }).click();
  await expect(page.getByText("A test notification is on its way.")).toBeVisible();
  const rows = await testReminders(request);
  const row = rows.find((r) => r.id === "test");
  expect(row).toBeDefined();
  expect(row?.payloadHex).not.toContain(hexOf("Unpile test notification"));
  expect(row?.payloadHex).not.toContain(hexOf("Notifications work"));
  expect(stub.open(row?.payloadHex ?? "")).toMatchObject({ v: 1, kind: "test", tag: "test" });
});

test("the recovery code shows as 8 groups of 4", async ({ page, watch }) => {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByTestId("recovery-code")).toHaveText(
    /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){7}$/,
  );
  expect(watch.requests.filter((u) => u.includes("/api/devices"))).toEqual([]);
});
