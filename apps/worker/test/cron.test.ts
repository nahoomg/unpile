import { fromB64u, toB64u } from "@unpile/core";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { runCron } from "../src/cron.ts";
import { FCM, makeApp, newDevice, pushMessage, register, signedRequest, urlOf } from "./helpers.ts";

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

async function setup(answer: (url: string) => number) {
  const all: Sent[] = [];
  const endpoint = `${FCM}-${crypto.randomUUID()}`;
  const clock = { ms: Date.UTC(2027, 0, 2, 9, 0, 30) };
  const ctx = makeApp({ clock });
  const device = await newDevice();
  await register(ctx.call, device, clock.ms);
  await ctx.call(
    await signedRequest(
      device,
      "PUT",
      "/api/push",
      { endpoint, newMailPayload: await pushMessage() },
      { nowMs: clock.ms },
    ),
  );
  const payload = await pushMessage();
  const put = async (id: string, sendAt: number) =>
    ctx.call(
      await signedRequest(
        device,
        "PUT",
        `/api/reminders/${id}`,
        { sendAt, payload, ttl: 86400, urgency: "high" },
        { nowMs: clock.ms },
      ),
    );
  const cron = () =>
    runCron(env, {
      now: () => clock.ms,
      fetch: async (input, init) => {
        const url = urlOf(input);
        all.push({
          url,
          headers: Object.fromEntries(new Headers(init?.headers).entries()),
          body: new Uint8Array(await new Response(init?.body).arrayBuffer()),
        });
        // Other tests' devices share this database; answer them with 201.
        const status = url === endpoint ? answer(url) : 201;
        if (status === 0) throw new Error("network down");
        return new Response(null, { status });
      },
    });
  const rows = async () =>
    (
      await env.DB.prepare(
        "SELECT id, send_at, attempts FROM reminders WHERE device_id = ?1 ORDER BY id",
      )
        .bind(device.id)
        .all<{ id: string; send_at: number; attempts: number }>()
    ).results;
  const sent = (): Sent[] => all.filter((s) => s.url === endpoint);
  return { ...ctx, device, endpoint, payload, put, cron, rows, sent, clock };
}

describe("AC6.3 cron sender", () => {
  it("AC6.3 sends due reminders with exactly the §7.3 headers and deletes them on 201", async () => {
    const { put, cron, rows, sent, clock, payload, endpoint } = await setup(() => 201);
    const nowS = Math.floor(clock.ms / 1000);
    await put("due-a-3", nowS - 30);
    await put("due-b-3", nowS + 3600);
    await cron();
    expect(sent()).toHaveLength(1);
    const [msg] = sent();
    expect(msg?.url).toBe(endpoint);
    const headers = msg?.headers ?? {};
    expect(Object.keys(headers).sort()).toEqual(
      ["authorization", "content-encoding", "content-type", "ttl", "urgency"].sort(),
    );
    expect(headers.ttl).toBe("86400");
    expect(headers.urgency).toBe("high");
    expect(headers["content-encoding"]).toBe("aes128gcm");
    expect(headers["content-type"]).toBe("application/octet-stream");
    expect(headers.authorization).toMatch(
      new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${env.VAPID_PUBLIC_KEY}$`),
    );
    const jwt = /t=([^,]+)/.exec(headers.authorization ?? "")?.[1] ?? "";
    const claims = JSON.parse(new TextDecoder().decode(fromB64u(jwt.split(".")[1] ?? ""))) as {
      aud: string;
      exp: number;
      sub: string;
    };
    expect(claims).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: nowS + 43200,
      sub: "mailto:dev@example.invalid",
    });
    expect(toB64u(msg?.body ?? new Uint8Array())).toBe(payload);
    expect((await rows()).map((r) => r.id)).toEqual(["due-b-3"]);
  });

  it("AC6.3 clears the endpoint and the device's reminders on 404 or 410", async () => {
    for (const status of [404, 410]) {
      const { put, cron, rows, call, device, clock } = await setup(() => status);
      const nowS = Math.floor(clock.ms / 1000);
      await put("due-a-3", nowS - 30);
      await put("due-b-3", nowS + 3600);
      await cron();
      expect(await rows()).toEqual([]);
      const res = await call(
        await signedRequest(device, "GET", "/api/status", undefined, { nowMs: clock.ms }),
      );
      expect((await res.json<{ push: unknown }>()).push).toEqual({ state: "expired" });
    }
  });

  it("AC6.3 retries 429, 5xx and network errors with backoff, up to 6 attempts", async () => {
    let status = 503;
    const { put, cron, rows, clock, sent } = await setup(() => status);
    const nowS = Math.floor(clock.ms / 1000);
    await put("due-a-3", nowS - 1);
    await cron();
    expect(await rows()).toEqual([{ id: "due-a-3", send_at: nowS + 900, attempts: 1 }]);
    for (const [attempt, next] of [
      [2, 429],
      [3, 0],
      [4, 500],
      [5, 503],
    ] as const) {
      status = next;
      clock.ms += 900_000 * attempt;
      await cron();
      const t = Math.floor(clock.ms / 1000);
      expect(await rows()).toEqual([
        { id: "due-a-3", send_at: t + 900 * attempt, attempts: attempt },
      ]);
    }
    clock.ms += 900_000 * 6;
    await cron();
    expect(await rows()).toEqual([]);
    expect(sent()).toHaveLength(6);
  });

  it("deletes a reminder the push service rejects for another reason", async () => {
    const { put, cron, rows, clock } = await setup(() => 400);
    await put("due-a-3", Math.floor(clock.ms / 1000) - 1);
    await cron();
    expect(await rows()).toEqual([]);
  });

  it("deletes usage rows older than 35 days", async () => {
    const { cron } = await setup(() => 201);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR REPLACE INTO usage_global (day, nano_usd, docs) VALUES ('2026-11-27', 1, 1)",
      ),
      env.DB.prepare(
        "INSERT OR REPLACE INTO usage_global (day, nano_usd, docs) VALUES ('2026-11-28', 1, 1)",
      ),
      env.DB.prepare(
        "INSERT OR REPLACE INTO usage_device (day, device_id, docs) VALUES ('2026-11-27', 'x', 1)",
      ),
    ]);
    await cron();
    const days = await env.DB.prepare(
      "SELECT day FROM usage_global WHERE day IN ('2026-11-27', '2026-11-28')",
    ).all<{ day: string }>();
    expect(days.results.map((r) => r.day)).toEqual(["2026-11-28"]);
    const device = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM usage_device WHERE day = '2026-11-27'",
    ).first<{ n: number }>();
    expect(device?.n).toBe(0);
  });
});
