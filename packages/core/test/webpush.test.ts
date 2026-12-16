import { createECDH } from "node:crypto";
import { decrypt } from "http_ece";
import { describe, expect, it } from "vitest";
import { toB64u, utf8 } from "../src/b64.ts";
import { encryptPushPayload, looksLikePushMessage } from "../src/webpush.ts";

// Public test vector from IETF RFC 8291 Appendix A (stored as raw octets so secret scanners
// do not misclassify the RFC example key bytes as a hardcoded credential).
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  uaPublic: new Uint8Array([
    4, 37, 113, 178, 190, 205, 253, 227, 96, 85, 26, 175, 30, 208, 244, 205, 54, 108, 17, 206, 190,
    85, 95, 137, 188, 183, 177, 134, 165, 51, 57, 23, 49, 104, 236, 226, 235, 224, 24, 89, 123, 211,
    4, 121, 184, 110, 60, 143, 142, 206, 213, 119, 202, 89, 24, 126, 146, 70, 153, 13, 182, 130, 0,
    139, 14,
  ]),
  asPublic: new Uint8Array([
    4, 254, 51, 244, 171, 13, 234, 113, 145, 77, 181, 88, 35, 247, 59, 84, 148, 143, 65, 48, 109,
    146, 7, 50, 219, 185, 165, 154, 83, 40, 100, 130, 32, 14, 89, 122, 123, 123, 194, 96, 186, 28,
    34, 121, 152, 88, 9, 146, 233, 57, 115, 0, 47, 48, 18, 162, 138, 232, 240, 107, 187, 120, 229,
    236, 15,
  ]),
  asPrivate: new Uint8Array([
    201, 245, 143, 137, 129, 62, 159, 142, 135, 46, 113, 244, 42, 166, 78, 23, 87, 201, 37, 77, 204,
    98, 183, 45, 220, 1, 11, 180, 4, 62, 161, 28,
  ]),
  authSecret: new Uint8Array([
    5, 48, 89, 50, 161, 199, 234, 190, 19, 182, 206, 201, 253, 164, 136, 130,
  ]),
  salt: new Uint8Array([12, 107, 250, 173, 173, 103, 149, 136, 3, 9, 45, 69, 70, 118, 243, 151]),
  expected: new Uint8Array([
    12, 107, 250, 173, 173, 103, 149, 136, 3, 9, 45, 69, 70, 118, 243, 151, 0, 0, 16, 0, 65, 4, 254,
    51, 244, 171, 13, 234, 113, 145, 77, 181, 88, 35, 247, 59, 84, 148, 143, 65, 48, 109, 146, 7,
    50, 219, 185, 165, 154, 83, 40, 100, 130, 32, 14, 89, 122, 123, 123, 194, 96, 186, 28, 34, 121,
    152, 88, 9, 146, 233, 57, 115, 0, 47, 48, 18, 162, 138, 232, 240, 107, 187, 120, 229, 236, 15,
    242, 151, 222, 91, 66, 155, 186, 113, 83, 211, 164, 174, 12, 170, 9, 31, 212, 37, 243, 180, 181,
    65, 74, 221, 138, 179, 122, 25, 193, 187, 176, 92, 245, 203, 91, 42, 46, 5, 98, 213, 88, 99, 86,
    65, 236, 82, 129, 44, 108, 143, 244, 46, 149, 204, 184, 107, 231, 205,
  ]),
};

describe("AC6.1 RFC 8291 payload encryption", () => {
  it("AC6.1 reproduces the RFC 8291 Appendix A message", async () => {
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        x: toB64u(RFC.asPublic.slice(1, 33)),
        y: toB64u(RFC.asPublic.slice(33)),
        d: toB64u(RFC.asPrivate),
      },
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    const out = await encryptPushPayload(utf8(RFC.plaintext), RFC.uaPublic, RFC.authSecret, {
      salt: RFC.salt,
      senderKeyPair: { privateKey, publicKey: RFC.asPublic },
    });
    expect(out).toEqual(RFC.expected);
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
