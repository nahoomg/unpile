import { HEADER_DEVICE } from "@unpile/core";
import { describe, expect, it } from "vitest";
import { makeApp, newDevice, register, signedRequest } from "./helpers.ts";

async function errorOf(res: Response): Promise<string> {
  return (await res.json<{ error: string }>()).error;
}

describe("AC1.5 signed requests", () => {
  it("AC1.5 accepts a correctly signed request", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const res = await call(await signedRequest(device, "GET", "/api/status"));
    expect(res.status).toBe(200);
  });

  it("AC1.5 rejects a wrong signature", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    const other = await newDevice();
    await register(call, device);
    const good = await signedRequest(device, "GET", "/api/status");
    const forged = await signedRequest(other, "GET", "/api/status");
    const headers = new Headers(good.headers);
    headers.set("X-Unpile-Signature", forged.headers.get("X-Unpile-Signature") ?? "");
    const res = await call(new Request(good.url, { headers }));
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe("bad_signature");
  });

  it("AC1.5 rejects a timestamp more than 300 s from server time", async () => {
    const { call, clock } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const nowS = Math.floor(clock.ms / 1000);
    for (const timeS of [nowS - 301, nowS + 301]) {
      const res = await call(
        await signedRequest(device, "GET", "/api/status", undefined, { timeS }),
      );
      expect(res.status).toBe(401);
      expect(await errorOf(res)).toBe("stale_time");
    }
    const edge = await call(
      await signedRequest(device, "GET", "/api/status", undefined, { timeS: nowS - 300 }),
    );
    expect(edge.status).toBe(200);
  });

  it("AC1.5 rejects an unknown device", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    const res = await call(await signedRequest(device, "GET", "/api/status"));
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe("unknown_device");
    const missing = await signedRequest(device, "GET", "/api/status");
    const headers = new Headers(missing.headers);
    headers.delete(HEADER_DEVICE);
    expect((await call(new Request(missing.url, { headers }))).status).toBe(401);
  });

  it("AC1.5 rejects a changed body", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const req = await signedRequest(device, "PUT", "/api/reminders/abc", { sendAt: 1 });
    const res = await call(new Request(req, { body: JSON.stringify({ sendAt: 2 }) }));
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe("bad_signature");
  });

  it("AC1.5 rejects a changed path", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const req = await signedRequest(device, "DELETE", "/api/reminders/abc");
    const res = await call(new Request(req.url.replace("/abc", "/abd"), req));
    expect(res.status).toBe(401);
    expect(await errorOf(res)).toBe("bad_signature");
    const query = await call(new Request(`${req.url}?x=1`, req));
    expect(query.status).toBe(401);
  });

  it("updates last_seen_at at most once an hour", async () => {
    const { call, clock, env } = makeApp();
    const device = await newDevice();
    await register(call, device, clock.ms);
    const seen = async (): Promise<number | undefined> =>
      (
        await env.DB.prepare("SELECT last_seen_at FROM devices WHERE id = ?1")
          .bind(device.id)
          .first<{ last_seen_at: number }>()
      )?.last_seen_at;
    const registered = await seen();
    clock.ms += 1800_000;
    await call(await signedRequest(device, "GET", "/api/status", undefined, { nowMs: clock.ms }));
    expect(await seen()).toBe(registered);
    clock.ms += 1900_000;
    await call(await signedRequest(device, "GET", "/api/status", undefined, { nowMs: clock.ms }));
    expect(await seen()).toBe(Math.floor(clock.ms / 1000));
  });
});
