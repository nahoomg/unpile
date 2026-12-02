import { publicJwkFromRaw, toB64u } from "@unpile/core";
import { describe, expect, it } from "vitest";
import { makeApp, newDevice, register, registrationBody, signedRequest, urlOf } from "./helpers.ts";

describe("AC1.2 device registration (server side)", () => {
  it("AC1.2 creates a device with 201, returns 200 and the same ID again", async () => {
    const { call, env } = makeApp();
    const device = await newDevice();
    const first = await register(call, device);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ deviceId: device.id });
    const again = await register(call, device);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ deviceId: device.id });
    const row = await env.DB.prepare("SELECT sign_key FROM devices WHERE id = ?1")
      .bind(device.id)
      .first<{ sign_key: string }>();
    expect(JSON.parse(row?.sign_key ?? "{}")).toEqual(publicJwkFromRaw(device.material.signPublic));
  });

  it("AC1.2 returns 409 for the same sign key with a different HPKE key", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    expect((await register(call, device)).status).toBe(201);
    const other = await newDevice();
    const body = {
      ...(registrationBody(device) as object),
      hpkeKey: toB64u(other.material.hpkePublic),
    };
    const res = await call(await signedRequest(device, "POST", "/api/devices", body));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "conflict" });
  });

  it("rejects a device header that doesn't match the key in the body", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    const other = await newDevice();
    const req = await signedRequest(other, "POST", "/api/devices", registrationBody(device));
    const res = await call(req);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "bad_signature" });
  });

  it("rejects a registration signed by another key, and a stale time", async () => {
    const { call, clock } = makeApp();
    const device = await newDevice();
    const forged = await signedRequest(device, "POST", "/api/devices", registrationBody(device));
    const tampered = new Request(forged, {
      body: JSON.stringify({
        ...(registrationBody(device) as object),
        turnstileToken: "dev-skip ",
      }),
    });
    const tamperedRes = await call(tampered);
    expect(tamperedRes.status).toBe(401);
    expect(await tamperedRes.json()).toMatchObject({ error: "bad_signature" });
    const stale = await signedRequest(device, "POST", "/api/devices", registrationBody(device), {
      timeS: Math.floor(clock.ms / 1000) - 301,
    });
    const res = await call(stale);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "stale_time" });
  });

  it("accepts the dev-skip token only in development and test with an empty secret", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    const res = await call(
      await signedRequest(device, "POST", "/api/devices", registrationBody(device, "real-token")),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "turnstile_failed" });
  });

  it("rejects malformed bodies", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    const res = await call(
      await signedRequest(device, "POST", "/api/devices", { signKey: "nope", hpkeKey: "x" }),
    );
    expect(res.status).toBe(400);
  });

  it("checks the Turnstile token with siteverify when a secret is set", async () => {
    const calls: Array<{ url: string; form: Record<string, string> }> = [];
    const { call } = makeApp({
      env: { TURNSTILE_SECRET: "0x4AAAAAAA-real-secret" },
      fetch: (input, init) => {
        const form = init?.body as FormData;
        calls.push({
          url: urlOf(input),
          form: Object.fromEntries(
            [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "file"]),
          ),
        });
        const ok = form.get("response") === "good-token";
        return Promise.resolve(Response.json({ success: ok, hostname: "unpile.test" }));
      },
    });
    const device = await newDevice();
    const bad = await call(
      await signedRequest(device, "POST", "/api/devices", registrationBody(device, "dev-skip")),
    );
    expect(bad.status).toBe(403);
    expect(calls).toHaveLength(0);
    const good = await call(
      await signedRequest(device, "POST", "/api/devices", registrationBody(device, "good-token")),
    );
    expect(good.status).toBe(201);
    expect(calls).toEqual([
      {
        url: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        form: { secret: "0x4AAAAAAA-real-secret", response: "good-token" },
      },
    ]);
  });
});

describe("AC7.7 production guardrails for registration", () => {
  it("AC7.7 refuses registration in production without a real Turnstile secret", async () => {
    const device = await newDevice();
    for (const secret of [
      "",
      "1x0000000000000000000000000000000AA",
      "2x0000000000000000000000000000000AB",
      "3x0000000000000000000000000000000FF",
    ]) {
      const { call } = makeApp({ env: { ENVIRONMENT: "production", TURNSTILE_SECRET: secret } });
      const res = await call(
        await signedRequest(device, "POST", "/api/devices", registrationBody(device)),
      );
      expect(res.status, secret).toBe(500);
      expect(await res.json()).toMatchObject({ error: "misconfigured" });
    }
  });

  it("AC7.7 refuses the dev-skip token in production", async () => {
    const { call } = makeApp({
      env: { ENVIRONMENT: "production", TURNSTILE_SECRET: "0x4AAAAAAA-real-secret" },
      fetch: () => Promise.resolve(Response.json({ success: false })),
    });
    const device = await newDevice();
    const res = await call(
      await signedRequest(device, "POST", "/api/devices", registrationBody(device)),
    );
    expect(res.status).toBe(403);
  });

  it("AC7.7 hides /api/__test/* outside the test environment", async () => {
    for (const environment of ["production", "development"]) {
      const { call } = makeApp({ env: { ENVIRONMENT: environment } });
      const res = await call(new Request("http://unpile.test/api/__test/reminders"));
      expect(res.status).toBe(404);
    }
    const { call } = makeApp();
    expect((await call(new Request("http://unpile.test/api/__test/reminders"))).status).toBe(200);
  });
});
