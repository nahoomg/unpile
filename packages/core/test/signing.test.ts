import { describe, expect, it } from "vitest";
import { fromB64u, utf8 } from "../src/b64.ts";
import { deriveKeyMaterial, importDeviceKeys, publicJwkFromRaw } from "../src/keys.ts";
import { generateSecret } from "../src/recovery.ts";
import { canonicalString, importVerifyKey, signRequest, verifyRequest } from "../src/signing.ts";

describe("request signing", () => {
  it("builds the canonical string exactly", () => {
    expect(canonicalString("get", "/api/mail/2f9c?x=1", "1797757200", new Uint8Array())).toBe(
      "UNPILE-REQUEST-V1\nGET\n/api/mail/2f9c?x=1\n1797757200\n47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU",
    );
  });

  it("signs with raw r||s and verifies, and rejects tampering", async () => {
    const material = deriveKeyMaterial(generateSecret());
    const keys = await importDeviceKeys(material);
    const verifyKey = await importVerifyKey(publicJwkFromRaw(material.signPublic));
    const body = utf8('{"text":"hello"}');
    const sig = await signRequest(keys.signPrivate, "POST", "/api/extract", "1797757200", body);
    expect(fromB64u(sig)).toHaveLength(64);
    expect(await verifyRequest(verifyKey, sig, "POST", "/api/extract", "1797757200", body)).toBe(
      true,
    );
    expect(await verifyRequest(verifyKey, sig, "PUT", "/api/extract", "1797757200", body)).toBe(
      false,
    );
    expect(await verifyRequest(verifyKey, sig, "POST", "/api/extracts", "1797757200", body)).toBe(
      false,
    );
    expect(await verifyRequest(verifyKey, sig, "POST", "/api/extract", "1797757201", body)).toBe(
      false,
    );
    expect(
      await verifyRequest(verifyKey, sig, "POST", "/api/extract", "1797757200", utf8("{}")),
    ).toBe(false);
    expect(await verifyRequest(verifyKey, "not-base64!", "POST", "/", "1", body)).toBe(false);
  });
});
