// Request signing (SPEC §4.2): ECDSA P-256 with SHA-256, raw r||s, over a canonical string.

import { fromB64u, toB64u, utf8 } from "./b64.ts";
import { sha256 } from "./hash.ts";
import type { PublicJwk } from "./keys.ts";

/** A protocol constant. Never change it, even if the product is renamed. */
export const REQUEST_LABEL = "UNPILE-REQUEST-V1";

export const HEADER_DEVICE = "X-Unpile-Device";
export const HEADER_TIME = "X-Unpile-Time";
export const HEADER_SIGNATURE = "X-Unpile-Signature";

/** Requests more than this many seconds from the server's clock are rejected. */
export const MAX_CLOCK_SKEW_S = 300;

const ECDSA_SHA256 = { name: "ECDSA", hash: "SHA-256" } as const;

export function canonicalString(
  method: string,
  pathAndQuery: string,
  time: string,
  body: Uint8Array,
): string {
  return [REQUEST_LABEL, method.toUpperCase(), pathAndQuery, time, toB64u(sha256(body))].join("\n");
}

export async function signRequest(
  signPrivate: CryptoKey,
  method: string,
  pathAndQuery: string,
  time: string,
  body: Uint8Array,
): Promise<string> {
  const data = utf8(canonicalString(method, pathAndQuery, time, body));
  return toB64u(new Uint8Array(await crypto.subtle.sign(ECDSA_SHA256, signPrivate, data)));
}

export async function importVerifyKey(jwk: PublicJwk): Promise<CryptoKey> {
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "verify",
  ]);
}

export async function verifyRequest(
  verifyKey: CryptoKey,
  signature: string,
  method: string,
  pathAndQuery: string,
  time: string,
  body: Uint8Array,
): Promise<boolean> {
  let sig: Uint8Array<ArrayBuffer>;
  try {
    sig = fromB64u(signature);
  } catch {
    return false;
  }
  if (sig.length !== 64) return false;
  const data = utf8(canonicalString(method, pathAndQuery, time, body));
  try {
    return await crypto.subtle.verify(ECDSA_SHA256, verifyKey, sig, data);
  } catch {
    return false;
  }
}
