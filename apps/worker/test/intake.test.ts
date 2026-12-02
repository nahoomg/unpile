import { openMail, utf8 } from "@unpile/core";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { MAX_MAIL_BYTES } from "../src/email.ts";
import { FCM, makeApp, pushMessage, signedRequest } from "./helpers.ts";
import { mailRows, MIME, setup } from "./mail-setup.ts";

describe("AC5.1 intake addresses", () => {
  it("AC5.1 returns <10-character token>@<INTAKE_DOMAIN>, the same on every call", async () => {
    const { address } = await setup();
    const first = await address();
    expect(first).toMatch(/^[0-9a-hjkmnp-tv-z]{10}@in\.unpile\.test$/);
    expect(await address()).toBe(first);
  });

  it("refuses intake without INTAKE_DOMAIN", async () => {
    const { device } = await setup();
    const app = makeApp({ env: { INTAKE_DOMAIN: "" } });
    const res = await app.call(await signedRequest(device, "POST", "/api/intake"));
    expect(res.status).toBe(500);
  });
});

describe("AC5.2 sealed mail", () => {
  it("AC5.2 stores one sealed R2 object and one mail row, never plaintext", async () => {
    const { address, deliver, device } = await setup();
    const to = await address();
    const raw = utf8(MIME);
    expect(await deliver(raw, to.toUpperCase())).toEqual([]);
    const rows = await mailRows(device);
    expect(rows).toHaveLength(1);
    const object = await env.MAIL.get(`mail/${device.id}/${rows[0]?.id ?? ""}`);
    expect(object).not.toBeNull();
    expect(object?.customMetadata).toEqual({});
    const sealed = new Uint8Array(await (object as R2ObjectBody).arrayBuffer());
    expect(sealed[0]).toBe(0x01);
    const text = new TextDecoder("latin1").decode(sealed);
    expect(text).not.toContain("Lakeside");
    expect(text).not.toContain("%PDF");
    const opened = await openMail(
      { privateKey: device.keys.hpkePrivate, publicKey: device.keys.hpkePublic },
      sealed,
    );
    expect(new TextDecoder().decode(opened)).toBe(MIME);
  });
});

describe("AC5.3 rejections", () => {
  it("AC5.3 rejects unknown tokens, other domains and malformed local parts", async () => {
    const { address, deliver } = await setup();
    const [token] = (await address()).split("@");
    const raw = utf8(MIME);
    for (const to of [
      "abcdefghjk@in.unpile.test",
      `${token ?? ""}@elsewhere.example`,
      `${token ?? ""}x@in.unpile.test`,
      "ILOU000000@in.unpile.test",
      "not-an-address",
    ]) {
      expect(await deliver(raw, to), to).toEqual(["Unknown address"]);
    }
  });

  it("AC5.3 rejects a message over 15 MiB", async () => {
    const { address, deliver, device } = await setup();
    const to = await address();
    expect(await deliver(utf8(MIME), to, MAX_MAIL_BYTES + 1)).toEqual([
      "Message too large (limit 15 MB)",
    ]);
    const big = new Uint8Array(MAX_MAIL_BYTES + 1);
    expect(await deliver(big, to, 10)).toEqual(["Message too large (limit 15 MB)"]);
    expect(await mailRows(device)).toEqual([]);
  });

  it("AC5.3 rejects with Mailbox full at 100 pending messages", async () => {
    const { address, deliver, device } = await setup();
    const to = await address();
    await env.DB.batch(
      Array.from({ length: 100 }, (_, i) =>
        env.DB.prepare(
          "INSERT INTO mail (id, device_id, size, received_at) VALUES (?1, ?2, 10, 1)",
        ).bind(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, device.id),
      ),
    );
    expect(await deliver(utf8(MIME), to)).toEqual(["Mailbox full"]);
    await env.DB.prepare("DELETE FROM mail WHERE device_id = ?1").bind(device.id).run();
  });
});

describe("AC5.6 new-mail push", () => {
  it("AC5.6 sends one push, then none within 30 minutes", async () => {
    const endpoint = `${FCM}-${crypto.randomUUID()}`;
    const { address, deliver, signed, pushes, clock } = await setup();
    expect(
      (await signed("PUT", "/api/push", { endpoint, newMailPayload: await pushMessage() })).status,
    ).toBe(204);
    const to = await address();
    await deliver(utf8(MIME), to);
    expect(pushes.filter((u) => u === endpoint)).toHaveLength(1);
    clock.ms += 29 * 60_000;
    await deliver(utf8(MIME), to);
    expect(pushes.filter((u) => u === endpoint)).toHaveLength(1);
    clock.ms += 2 * 60_000;
    await deliver(utf8(MIME), to);
    expect(pushes.filter((u) => u === endpoint)).toHaveLength(2);
  });
});
