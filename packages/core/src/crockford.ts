// Crockford base32 with big-endian bit packing (SPEC §9.2).

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

const DECODE = new Map<string, number>();
for (let i = 0; i < ALPHABET.length; i++) DECODE.set(ALPHABET.charAt(i), i);
DECODE.set("I", 1);
DECODE.set("L", 1);
DECODE.set("O", 0);

/** Encodes bytes, padding the last group with zero bits. Upper case. */
export function crockfordEncode(bytes: Uint8Array): string {
  let out = "";
  let value = 0;
  let bits = 0;
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET.charAt((value >> bits) & 31);
    }
  }
  if (bits > 0) out += ALPHABET.charAt((value << (5 - bits)) & 31);
  return out;
}

/** Strips what decoding ignores (spaces and hyphens) and upper-cases. */
export function crockfordNormalize(text: string): string {
  return text.replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Decodes Crockford base32, ignoring case, spaces and hyphens, and reading I and L as 1 and
 * O as 0. Returns null on any other character. Trailing bits that don't fill a byte are dropped.
 */
export function crockfordDecode(text: string): Uint8Array<ArrayBuffer> | null {
  const clean = crockfordNormalize(text);
  const out = new Uint8Array(Math.floor((clean.length * 5) / 8));
  let value = 0;
  let bits = 0;
  let o = 0;
  for (const char of clean) {
    const v = DECODE.get(char);
    if (v === undefined) return null;
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (value >> bits) & 0xff;
    }
  }
  return out;
}
