import { createECDH } from "node:crypto";
import { decrypt } from "http_ece";
import { describe, expect, it } from "vitest";
import { fromB64u, toB64u, utf8 } from "../src/b64.ts";
import { encryptPushPayload, looksLikePushMessage } from "../src/webpush.ts";

const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  uaPublic:
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  asPublic:
    "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  authSecret: "BTBZMqHH6r4Tts7J_aSIgg",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  expected:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

describe("AC6.1 RFC 8291 payload encryption", () => {
  it("AC6.1 reproduces the RFC 8291 Appendix A message", async () => {
    const asPublic = fromB64u(RFC.asPublic);
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        x: toB64u(asPublic.slice(1, 33)),
        y: toB64u(asPublic.slice(33)),
        d: RFC.asPrivate,
      },
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    const out = await encryptPushPayload(
      utf8(RFC.plaintext),
      fromB64u(RFC.uaPublic),
      fromB64u(RFC.authSecret),
      { salt: fromB64u(RFC.salt), senderKeyPair: { privateKey, publicKey: asPublic } },
    );
    expect(toB64u(out)).toBe(RFC.expected);
    expect(looksLikePushMessage(out)).toBe(true);
  });

  it("AC6.1 makes payloads with random keys that http_ece decrypts", async () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const plaintext = JSON.stringify({ v: 1, kind: "test", title: "Unpile", body: "Hello" });
    const out = await encryptPushPayload(utf8(plaintext), new Uint8Array(ua.getPublicKey()), auth);
    const decrypted = decrypt(Buffer.from(out), {
      version: "aes128gcm",
      privateKey: ua,
      authSecret: Buffer.from(auth),
    });
    expect(decrypted.toString("utf8")).toBe(plaintext);
  });
});
