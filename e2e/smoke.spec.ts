import { apiRequests, expect, offOrigin, test } from "./fixtures.ts";

const CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com; worker-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; manifest-src 'self'";

test("health answers through the local server", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true, version: "1.0.0" });
  expect(res.headers()["cache-control"]).toBe("no-store");
});

test("AC7.1 / carries the security headers", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  const headers = res.headers();
  expect(headers["content-security-policy"]).toBe(CSP);
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["permissions-policy"]).toBe(
    "camera=(self), microphone=(), geolocation=(), payment=()",
  );
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
});

test("the empty state shows with no API requests", async ({ page, watch }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nothing to do" })).toBeVisible();
  await expect(
    page.getByText("Snap a letter or forward a bill, and Unpile tells you what it wants and when."),
  ).toBeVisible();
  expect(apiRequests(watch)).toEqual([]);
  expect(offOrigin(watch)).toEqual([]);
});
