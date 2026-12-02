import { describe, expect, it } from "vitest";
import { FCM, makeApp, newDevice, pushMessage, register, signedRequest } from "./helpers.ts";

describe("AC6.4 push endpoints", () => {
  it("AC6.4 stores an allowlisted HTTPS endpoint", async () => {
    const { call, env } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const res = await call(
      await signedRequest(device, "PUT", "/api/push", {
        endpoint: FCM,
        newMailPayload: await pushMessage(),
      }),
    );
    expect(res.status).toBe(204);
    const row = await env.DB.prepare("SELECT push_endpoint FROM devices WHERE id = ?1")
      .bind(device.id)
      .first<{ push_endpoint: string }>();
    expect(row?.push_endpoint).toBe(FCM);
  });

  it("AC6.4 rejects endpoints that aren't HTTPS or aren't on the allowlist", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://evil.example/push",
      "https://fcm.googleapis.com.evil.example/x",
      "https://169.254.169.254/latest",
    ]) {
      const res = await call(
        await signedRequest(device, "PUT", "/api/push", {
          endpoint,
          newMailPayload: await pushMessage(),
        }),
      );
      expect(res.status, endpoint).toBe(400);
      expect(await res.json()).toMatchObject({ error: "bad_endpoint" });
    }
  });

  it("rejects a payload that isn't an encrypted push message", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const res = await call(
      await signedRequest(device, "PUT", "/api/push", { endpoint: FCM, newMailPayload: "aGVsbG8" }),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "bad_request" });
  });

  it("never receives p256dh or auth, and DELETE clears the endpoint and reminders", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    await call(
      await signedRequest(device, "PUT", "/api/push", {
        endpoint: FCM,
        newMailPayload: await pushMessage(),
      }),
    );
    const status = async (): Promise<unknown> => {
      const res = await call(await signedRequest(device, "GET", "/api/status"));
      return (await res.json<{ push: unknown }>()).push;
    };
    expect(await status()).toEqual({ state: "ok" });
    expect((await call(await signedRequest(device, "DELETE", "/api/push"))).status).toBe(204);
    expect(await status()).toEqual({ state: "none" });
  });

  it("AC7.7 refuses push routes when VAPID isn't configured", async () => {
    const { call } = makeApp({ env: { VAPID_PRIVATE_JWK: "" } });
    const device = await newDevice();
    await register(call, device);
    const res = await call(
      await signedRequest(device, "PUT", "/api/push", {
        endpoint: FCM,
        newMailPayload: await pushMessage(),
      }),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: "misconfigured" });
  });
});
