// Sealed mail (SPEC §4.6): 0x01 ‖ 65-byte HPKE enc ‖ ciphertext. HPKE base mode with
// DHKEM(P-256, HKDF-SHA256), HKDF-SHA256 and AES-128-GCM; info "intake-mail/v1"; no AAD.

import { Aes128Gcm, CipherSuite, DhkemP256HkdfSha256, HkdfSha256 } from "@hpke/core";
import { concatBytes, utf8 } from "./b64.ts";

export const SEALED_MAIL_VERSION = 0x01;
/** A protocol constant. Never change it, even if the product is renamed. */
export const MAIL_INFO = "intake-mail/v1";
const ENC_BYTES = 65;

function suite(): CipherSuite {
  return new CipherSuite({
    kem: new DhkemP256HkdfSha256(),
    kdf: new HkdfSha256(),
    aead: new Aes128Gcm(),
  });
}

export async function sealMail(
  recipientPublic: Uint8Array,
  plaintext: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const s = suite();
  const recipientPublicKey = await s.kem.importKey(
    "raw",
    Uint8Array.from(recipientPublic).buffer,
    true,
  );
  const { ct, enc } = await s.seal({ recipientPublicKey, info: utf8(MAIL_INFO) }, plaintext);
  if (enc.byteLength !== ENC_BYTES) throw new Error("Unexpected HPKE enc length");
  return concatBytes(
    new Uint8Array([SEALED_MAIL_VERSION]),
    new Uint8Array(enc),
    new Uint8Array(ct),
  );
}

export async function openMail(
  recipient: { privateKey: CryptoKey; publicKey: CryptoKey },
  sealed: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  if (sealed.length < 1 + ENC_BYTES + 16 || sealed[0] !== SEALED_MAIL_VERSION) {
    throw new Error("Not a sealed Unpile message");
  }
  const enc = sealed.slice(1, 1 + ENC_BYTES);
  const ciphertext = sealed.slice(1 + ENC_BYTES);
  const plaintext = await suite().open(
    { recipientKey: recipient, enc: enc.buffer, info: utf8(MAIL_INFO) },
    ciphertext,
  );
  return new Uint8Array(plaintext);
}
