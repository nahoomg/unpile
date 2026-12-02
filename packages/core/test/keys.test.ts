import { describe, expect, it } from "vitest";
import { fromHex, toHex } from "../src/b64.ts";
import {
  deriveKeyMaterial,
  deviceIdFromPublicKey,
  importDeviceKeys,
  isP256Point,
  publicJwkFromRaw,
  rawFromPublicJwk,
} from "../src/keys.ts";
import { recoveryCodeFromSecret } from "../src/recovery.ts";

const SECRET = fromHex("000102030405060708090a0b0c0d0e0f");

describe("AC1.4 key derivation", () => {
  it("AC1.4 reproduces the SPEC §9.2 test vector", () => {
    const keys = deriveKeyMaterial(SECRET);
    expect(recoveryCodeFromSecret(SECRET)).toBe("000G-40R4-0M30-E209-185G-R38E-1XZ3-RMHF");
    expect(toHex(keys.signPrivate)).toBe(
      "1cb62ad1432ffd5b95e6975577ffc4fb158b22ee1d4cc6c324970c019a90301b",
    );
    expect(toHex(keys.signPublic)).toBe(
      "04338c8bd020ee165d4e6b1b490eaaba9d8c72f469df6ca2db224f5c7ac1628854c368b57dad691e1b73f0b11440ea10d56b8361c6ae8e5c2334bdb5ac08d52f34",
    );
    expect(toHex(keys.hpkePrivate)).toBe(
      "d2b95cb9638a692807b758c8f82ddde1b5ce6678818e6cfd0516d82f1304babb",
    );
    expect(toHex(keys.hpkePublic)).toBe(
      "042cd2c1f32126874c6e0d6b0987d238ce9c465616c7a333169fb4b93d446fd525e6c141c498e8435ab1f58127ccec44af0a3abd987825d1948c42bed30990942e",
    );
    expect(toHex(keys.backupKey)).toBe(
      "d0d9ac07a63ed27315fd773fd6e05df280ad224a2fb2d5fcf3484c553a3057c6",
    );
    expect(deviceIdFromPublicKey(keys.signPublic)).toBe("4n1z1sszj4fecy93");
  });

  it("imports private keys as non-extractable CryptoKeys", async () => {
    const keys = await importDeviceKeys(deriveKeyMaterial(SECRET));
    expect(keys.signPrivate.extractable).toBe(false);
    expect(keys.signPrivate.algorithm.name).toBe("ECDSA");
    expect(keys.hpkePrivate.extractable).toBe(false);
    expect(keys.hpkePrivate.usages).toEqual(["deriveBits"]);
    expect(keys.backupKey.extractable).toBe(false);
    expect(keys.hpkePublic.extractable).toBe(true);
    await expect(crypto.subtle.exportKey("jwk", keys.signPrivate)).rejects.toThrow();
  });

  it("converts public keys between JWK and raw points", () => {
    const { signPublic } = deriveKeyMaterial(SECRET);
    const jwk = publicJwkFromRaw(signPublic);
    expect(rawFromPublicJwk(jwk)).toEqual(signPublic);
    expect(rawFromPublicJwk({ ...jwk, crv: "P-384" })).toBeNull();
    expect(rawFromPublicJwk({ ...jwk, y: jwk.x })).toBeNull();
    expect(isP256Point(signPublic)).toBe(true);
    expect(isP256Point(signPublic.slice(0, 64))).toBe(false);
  });
});
