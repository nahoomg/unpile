import { describe, expect, it } from "vitest";
import { utf8 } from "../src/b64.ts";
import { MAIL_INFO, openMail, sealMail } from "../src/hpke.ts";
import { deriveKeyMaterial, importDeviceKeys } from "../src/keys.ts";
import { generateSecret } from "../src/recovery.ts";
import { Aes128Gcm, CipherSuite, DhkemP256HkdfSha256, HkdfSha256 } from "@hpke/core";

describe("sealed mail", () => {
  it("seals to the device key and opens with a non-extractable key pair", async () => {
    const material = deriveKeyMaterial(generateSecret());
    const keys = await importDeviceKeys(material);
    const message = utf8("From: Lakeside Internet <billing@lakeside.example>\r\n\r\nHallo");
    const sealed = await sealMail(material.hpkePublic, message);
    expect(sealed[0]).toBe(0x01);
    expect(sealed.length).toBe(1 + 65 + message.length + 16);
    expect(Buffer.from(sealed).includes(Buffer.from("Lakeside"))).toBe(false);
    const opened = await openMail(
      { privateKey: keys.hpkePrivate, publicKey: keys.hpkePublic },
      sealed,
    );
    expect(opened).toEqual(message);
  });

  it("fails to open with a different info string", async () => {
    const material = deriveKeyMaterial(generateSecret());
    const keys = await importDeviceKeys(material);
    const sealed = await sealMail(material.hpkePublic, utf8("hello"));
    const suite = new CipherSuite({
      kem: new DhkemP256HkdfSha256(),
      kdf: new HkdfSha256(),
      aead: new Aes128Gcm(),
    });
    await expect(
      suite.open(
        {
          recipientKey: { privateKey: keys.hpkePrivate, publicKey: keys.hpkePublic },
          enc: sealed.slice(1, 66).buffer,
          info: utf8(`${MAIL_INFO}x`),
        },
        sealed.slice(66),
      ),
    ).rejects.toThrow();
  });

  it("fails to open with another device's key or a wrong version byte", async () => {
    const a = deriveKeyMaterial(generateSecret());
    const b = await importDeviceKeys(deriveKeyMaterial(generateSecret()));
    const sealed = await sealMail(a.hpkePublic, utf8("hello"));
    await expect(
      openMail({ privateKey: b.hpkePrivate, publicKey: b.hpkePublic }, sealed),
    ).rejects.toThrow();
    const keysA = await importDeviceKeys(a);
    const wrong = sealed.slice();
    wrong[0] = 2;
    await expect(
      openMail({ privateKey: keysA.hpkePrivate, publicKey: keysA.hpkePublic }, wrong),
    ).rejects.toThrow();
  });
});
