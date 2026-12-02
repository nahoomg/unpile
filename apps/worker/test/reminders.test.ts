import { describe, expect, it } from "vitest";
import { FCM, makeApp, newDevice, pushMessage, register, signedRequest } from "./helpers.ts";

const SEND_AT = 1_798_880_400;

async function withPush() {
  const ctx = makeApp();
  const device = await newDevice();
  await register(ctx.call, device);
  await ctx.call(
    await signedRequest(device, "PUT", "/api/push", {
      endpoint: FCM,
      newMailPayload: await pushMessage(),
    }),
  );
  return { ...ctx, device };
}

describe("reminders", () => {
  it("stores, lists, replaces and deletes reminders", async () => {
    const { call, device } = await withPush();
    const payload = await pushMessage();
    const put = (id: string, sendAt: number) =>
      signedRequest(device, "PUT", `/api/reminders/${id}`, {
        sendAt,
        payload,
        ttl: 86400,
        urgency: "normal",
      });
    expect((await call(await put("due-abc-3", SEND_AT))).status).toBe(204);
    expect((await call(await put("test", SEND_AT - 10))).status).toBe(204);
    expect((await call(await put("due-abc-3", SEND_AT + 60))).status).toBe(204);
    const list = await call(await signedRequest(device, "GET", "/api/reminders"));
    expect(await list.json()).toEqual({
      reminders: [
        { id: "test", sendAt: SEND_AT - 10 },
        { id: "due-abc-3", sendAt: SEND_AT + 60 },
      ],
    });
    expect((await call(await signedRequest(device, "DELETE", "/api/reminders/test"))).status).toBe(
      204,
    );
    expect(
      (await call(await signedRequest(device, "DELETE", "/api/reminders/missing"))).status,
    ).toBe(204);
    const after = await call(await signedRequest(device, "GET", "/api/reminders"));
    expect(await after.json()).toEqual({ reminders: [{ id: "due-abc-3", sendAt: SEND_AT + 60 }] });
  });

  it("enforces the §4.1 limits", async () => {
    const { call, device } = await withPush();
    const payload = await pushMessage();
    const bad = [
      { sendAt: 1_599_999_999, payload, ttl: 86400, urgency: "normal" },
      { sendAt: 4_102_444_801, payload, ttl: 86400, urgency: "normal" },
      { sendAt: SEND_AT, payload, ttl: 59, urgency: "normal" },
      { sendAt: SEND_AT, payload, ttl: 2_419_201, urgency: "normal" },
      { sendAt: SEND_AT, payload, ttl: 86400, urgency: "low" },
      { sendAt: SEND_AT, payload: "aGVsbG8", ttl: 86400, urgency: "normal" },
      { sendAt: SEND_AT + 0.5, payload, ttl: 86400, urgency: "normal" },
    ];
    for (const body of bad) {
      const res = await call(await signedRequest(device, "PUT", "/api/reminders/x", body));
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    const longId = "a".repeat(65);
    const res = await call(
      await signedRequest(device, "PUT", `/api/reminders/${longId}`, {
        sendAt: SEND_AT,
        payload,
        ttl: 60,
        urgency: "high",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("returns no_push without a push endpoint", async () => {
    const { call } = makeApp();
    const device = await newDevice();
    await register(call, device);
    const res = await call(
      await signedRequest(device, "PUT", "/api/reminders/test", {
        sendAt: SEND_AT,
        payload: await pushMessage(),
        ttl: 86400,
        urgency: "normal",
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "no_push" });
  });

  it("returns too_many past 200 reminders, but still replaces existing ones", async () => {
    const { call, device, env } = await withPush();
    const payload = await pushMessage();
    const statements = [];
    for (let i = 0; i < 200; i++) {
      statements.push(
        env.DB.prepare(
          "INSERT INTO reminders (device_id, id, send_at, payload, ttl, urgency) VALUES (?1, ?2, ?3, ?4, 86400, 'normal')",
        ).bind(device.id, `r${i}`, SEND_AT, new Uint8Array([1])),
      );
    }
    await env.DB.batch(statements);
    const body = { sendAt: SEND_AT, payload, ttl: 86400, urgency: "normal" };
    const res = await call(await signedRequest(device, "PUT", "/api/reminders/one-more", body));
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: "too_many" });
    const replace = await call(await signedRequest(device, "PUT", "/api/reminders/r5", body));
    expect(replace.status).toBe(204);
  });
});
