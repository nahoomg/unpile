import { utf8 } from "@unpile/core";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { runCron } from "../src/cron.ts";
import { newDevice, register, signedRequest } from "./helpers.ts";
import { mailRows, MIME, setup } from "./mail-setup.ts";

describe("AC5.5 mail expiry", () => {
  it("AC5.5 the cron removes mail older than 30 days, row and object", async () => {
    const now = Date.UTC(2027, 2, 1);
    const { address, deliver, device, clock } = await setup({ clockMs: now - 31 * 86_400_000 });
    const to = await address();
    await deliver(utf8(MIME), to);
    clock.ms = now - 29 * 86_400_000;
    await deliver(utf8(MIME), to);
    const before = await mailRows(device);
    expect(before).toHaveLength(2);
    await runCron(env, { fetch: () => Promise.reject(new Error("no")), now: () => now });
    const after = await mailRows(device);
    expect(after).toHaveLength(1);
    const old = before.find((r) => !after.some((a) => a.id === r.id));
    expect(await env.MAIL.get(`mail/${device.id}/${old?.id ?? ""}`)).toBeNull();
    expect(await env.MAIL.get(`mail/${device.id}/${after[0]?.id ?? ""}`)).not.toBeNull();
  });
});

describe("mail routes", () => {
  it("lists, downloads and deletes a device's own mail; other devices get 404", async () => {
    const { address, deliver, signed, call, clock } = await setup();
    await deliver(utf8(MIME), await address());
    const list = await (
      await signed("GET", "/api/mail")
    ).json<{
      mail: Array<{ id: string; size: number; receivedAt: number }>;
    }>();
    expect(list.mail).toHaveLength(1);
    const [item] = list.mail;
    expect(item?.receivedAt).toBe(Math.floor(clock.ms / 1000));
    const download = await signed("GET", `/api/mail/${item?.id ?? ""}`);
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("application/octet-stream");
    expect(new Uint8Array(await download.arrayBuffer())[0]).toBe(0x01);

    const other = await newDevice();
    await register(call, other, clock.ms);
    const stolen = await call(
      await signedRequest(other, "GET", `/api/mail/${item?.id ?? ""}`, undefined, {
        nowMs: clock.ms,
      }),
    );
    expect(stolen.status).toBe(404);
    await call(
      await signedRequest(other, "DELETE", `/api/mail/${item?.id ?? ""}`, undefined, {
        nowMs: clock.ms,
      }),
    );
    expect(
      (await (await signed("GET", "/api/mail")).json<{ mail: unknown[] }>()).mail,
    ).toHaveLength(1);

    expect((await signed("DELETE", `/api/mail/${item?.id ?? ""}`)).status).toBe(204);
    expect((await (await signed("GET", "/api/mail")).json<{ mail: unknown[] }>()).mail).toEqual([]);
    expect((await signed("GET", `/api/mail/${item?.id ?? ""}`)).status).toBe(404);
    expect((await signed("DELETE", `/api/mail/${item?.id ?? ""}`)).status).toBe(204);
  });

  it("reports the address and pending mail in /api/status", async () => {
    const { address, deliver, signed } = await setup();
    const to = await address();
    await deliver(utf8(MIME), to);
    const status = await (
      await signed("GET", "/api/status")
    ).json<{
      intake: { address: string };
      mail: { pending: number };
    }>();
    expect(status.intake.address).toBe(to);
    expect(status.mail.pending).toBe(1);
  });
});
