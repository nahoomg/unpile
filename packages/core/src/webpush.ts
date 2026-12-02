// RFC 8291 message encryption, done on the device (SPEC §7.2). The server never sees the keys.

import { concatBytes, utf8 } from "./b64.ts";
import { hkdfSha256 } from "./hash.ts";

export const RECORD_SIZE = 4096;

export interface SenderKeyPair {
  /** ECDH P-256 private key. */
  privateKey: CryptoKey;
  /** The matching 65-byte uncompressed public key. */
  publicKey: Uint8Array;
}

export interface EncryptOptions {
  /** For tests only. */
  salt?: Uint8Array;
  /** For tests only. */
  senderKeyPair?: SenderKeyPair;
}

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

async function ephemeralKeyPair(): Promise<SenderKeyPair> {
  const pair = await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { privateKey: pair.privateKey, publicKey };
}

export async function encryptPushPayload(
  plaintext: Uint8Array,
  uaPublic: Uint8Array,
  authSecret: Uint8Array,
  opts: EncryptOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  if (uaPublic.length !== 65) throw new Error("uaPublic must be 65 bytes");
  if (authSecret.length !== 16) throw new Error("authSecret must be 16 bytes");
  const sender = opts.senderKeyPair ?? (await ephemeralKeyPair());
  const uaKey = await crypto.subtle.importKey("raw", Uint8Array.from(uaPublic), ECDH, false, []);
  const ecdh = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, sender.privateKey, 256),
  );
  const keyInfo = concatBytes(
    utf8("WebPush: info"),
    new Uint8Array([0]),
    uaPublic,
    sender.publicKey,
  );
  const ikm = hkdfSha256(ecdh, authSecret, keyInfo, 32);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = hkdfSha256(
    ikm,
    salt,
    concatBytes(utf8("Content-Encoding: aes128gcm"), new Uint8Array([0])),
    16,
  );
  const nonce = hkdfSha256(
    ikm,
    salt,
    concatBytes(utf8("Content-Encoding: nonce"), new Uint8Array([0])),
    12,
  );
  const key = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      concatBytes(plaintext, new Uint8Array([2])),
    ),
  );
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = 65;
  return concatBytes(header, sender.publicKey, ciphertext);
}

/** Checks the RFC 8188 header of an aes128gcm message: salt, record size and a 65-byte key ID. */
export function looksLikePushMessage(bytes: Uint8Array): boolean {
  if (bytes.length < 21 + 65 + 17) return false;
  const rs = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16);
  return rs >= 18 && bytes[20] === 65 && bytes[21] === 4;
}
