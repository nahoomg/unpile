// Deterministic device keys from the recovery secret (SPEC §9.2), and their WebCrypto forms.

import { mapHashToField } from "@noble/curves/abstract/modular.js";
import { p256 } from "@noble/curves/nist.js";
import { fromB64u, toB64u, utf8 } from "./b64.ts";
import { crockfordEncode } from "./crockford.ts";
import { hkdfSha256, sha256 } from "./hash.ts";
import { RECOVERY_LABEL } from "./recovery.ts";

/** Protocol constants. Never change them, even if the product is renamed. */
export const SIGN_KEY_INFO = "device-sign/v1";
export const HPKE_KEY_INFO = "intake-hpke/v1";
export const BACKUP_KEY_INFO = "backup/v1";

export interface KeyMaterial {
  signPrivate: Uint8Array<ArrayBuffer>;
  signPublic: Uint8Array<ArrayBuffer>;
  hpkePrivate: Uint8Array<ArrayBuffer>;
  hpkePublic: Uint8Array<ArrayBuffer>;
  backupKey: Uint8Array<ArrayBuffer>;
}

export interface PublicJwk {
  kty: "EC";
  crv: "P-256";
  x: string;
  y: string;
}

const ORDER = p256.Point.CURVE().n;

function deriveScalar(secret: Uint8Array, info: string): Uint8Array<ArrayBuffer> {
  const okm = hkdfSha256(secret, utf8(RECOVERY_LABEL), info, 48);
  return Uint8Array.from(mapHashToField(okm, ORDER));
}

export function deriveKeyMaterial(secret: Uint8Array): KeyMaterial {
  const signPrivate = deriveScalar(secret, SIGN_KEY_INFO);
  const hpkePrivate = deriveScalar(secret, HPKE_KEY_INFO);
  return {
    signPrivate,
    signPublic: Uint8Array.from(p256.getPublicKey(signPrivate, false)),
    hpkePrivate,
    hpkePublic: Uint8Array.from(p256.getPublicKey(hpkePrivate, false)),
    backupKey: hkdfSha256(secret, utf8(RECOVERY_LABEL), BACKUP_KEY_INFO, 32),
  };
}

/** Lowercase Crockford base32 of the first 10 bytes of SHA-256 of the 65-byte sign key. */
export function deviceIdFromPublicKey(signPublic: Uint8Array): string {
  if (signPublic.length !== 65 || signPublic[0] !== 4) throw new Error("Expected a 65-byte point");
  return crockfordEncode(sha256(signPublic).slice(0, 10)).toLowerCase();
}

export function publicJwkFromRaw(raw: Uint8Array): PublicJwk {
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("Expected a 65-byte point");
  return { kty: "EC", crv: "P-256", x: toB64u(raw.slice(1, 33)), y: toB64u(raw.slice(33, 65)) };
}

/** Returns the 65-byte point of a P-256 public JWK, or null if it isn't one on the curve. */
export function rawFromPublicJwk(jwk: unknown): Uint8Array<ArrayBuffer> | null {
  if (typeof jwk !== "object" || jwk === null) return null;
  const { kty, crv, x, y } = jwk as Record<string, unknown>;
  if (kty !== "EC" || crv !== "P-256" || typeof x !== "string" || typeof y !== "string") {
    return null;
  }
  try {
    const xs = fromB64u(x);
    const ys = fromB64u(y);
    if (xs.length !== 32 || ys.length !== 32) return null;
    const raw = new Uint8Array(65);
    raw[0] = 4;
    raw.set(xs, 1);
    raw.set(ys, 33);
    p256.Point.fromBytes(raw).assertValidity();
    return raw;
  } catch {
    return null;
  }
}

/** True when the bytes are an uncompressed P-256 point on the curve. */
export function isP256Point(raw: Uint8Array): boolean {
  if (raw.length !== 65 || raw[0] !== 4) return false;
  try {
    p256.Point.fromBytes(raw).assertValidity();
    return true;
  } catch {
    return false;
  }
}

function privateJwk(d: Uint8Array, pub: Uint8Array): JsonWebKey {
  return { ...publicJwkFromRaw(pub), d: toB64u(d) };
}

export interface DeviceKeys {
  /** ECDSA P-256, non-extractable. */
  signPrivate: CryptoKey;
  /** ECDH P-256, non-extractable, for opening sealed mail. */
  hpkePrivate: CryptoKey;
  /** ECDH P-256, extractable, because HPKE opening takes the key pair. */
  hpkePublic: CryptoKey;
  /** AES-256-GCM, non-extractable. */
  backupKey: CryptoKey;
}

export async function importDeviceKeys(material: KeyMaterial): Promise<DeviceKeys> {
  const ecdsa = { name: "ECDSA", namedCurve: "P-256" };
  const ecdh = { name: "ECDH", namedCurve: "P-256" };
  const [signPrivate, hpkePrivate, hpkePublic, backupKey] = await Promise.all([
    crypto.subtle.importKey(
      "jwk",
      privateJwk(material.signPrivate, material.signPublic),
      ecdsa,
      false,
      ["sign"],
    ),
    crypto.subtle.importKey(
      "jwk",
      privateJwk(material.hpkePrivate, material.hpkePublic),
      ecdh,
      false,
      ["deriveBits"],
    ),
    crypto.subtle.importKey("raw", material.hpkePublic, ecdh, true, []),
    crypto.subtle.importKey("raw", material.backupKey, { name: "AES-GCM" }, false, [
      "encrypt",
      "decrypt",
    ]),
  ]);
  return { signPrivate, hpkePrivate, hpkePublic, backupKey };
}
