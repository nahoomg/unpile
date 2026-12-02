// Recovery codes (SPEC §9.2): Crockford base32 of the 16-byte secret plus a 4-byte checksum,
// shown as 8 groups of 4 characters.

import { concatBytes, utf8 } from "./b64.ts";
import { crockfordDecode, crockfordEncode, crockfordNormalize } from "./crockford.ts";
import { sha256 } from "./hash.ts";

/** A protocol constant. Never change it, even if the product is renamed. */
export const RECOVERY_LABEL = "recovery-code/v1";

export const SECRET_BYTES = 16;
const CHECKSUM_BYTES = 4;
const CODE_CHARS = 32;

export function generateSecret(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(SECRET_BYTES));
}

function checksum(secret: Uint8Array): Uint8Array {
  return sha256(concatBytes(utf8(RECOVERY_LABEL), secret)).slice(0, CHECKSUM_BYTES);
}

/** `XXXX-XXXX-…`, 8 groups of 4. */
export function recoveryCodeFromSecret(secret: Uint8Array): string {
  if (secret.length !== SECRET_BYTES) throw new Error("A recovery secret is 16 bytes");
  const chars = crockfordEncode(concatBytes(secret, checksum(secret)));
  return (chars.match(/.{4}/g) ?? []).join("-");
}

/** Returns the secret, or null when the code is malformed or its checksum fails. */
export function secretFromRecoveryCode(code: string): Uint8Array<ArrayBuffer> | null {
  if (crockfordNormalize(code).length !== CODE_CHARS) return null;
  const bytes = crockfordDecode(code);
  if (bytes?.length !== SECRET_BYTES + CHECKSUM_BYTES) return null;
  const secret = bytes.slice(0, SECRET_BYTES);
  const expected = checksum(secret);
  for (let i = 0; i < CHECKSUM_BYTES; i++) {
    if (bytes[SECRET_BYTES + i] !== expected[i]) return null;
  }
  return secret;
}
