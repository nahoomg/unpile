// Synchronous hashing and HKDF from @noble/hashes, so derivations work the same everywhere.

import { hkdf as nobleHkdf } from "@noble/hashes/hkdf.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import { utf8 } from "./b64.ts";

export function sha256(data: Uint8Array): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(nobleSha256(data));
}

export function hkdfSha256(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array | string,
  length: number,
): Uint8Array<ArrayBuffer> {
  const infoBytes = typeof info === "string" ? utf8(info) : info;
  return Uint8Array.from(nobleHkdf(nobleSha256, ikm, salt, infoBytes, length));
}
