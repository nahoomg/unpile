// WebCrypto calls whose typings differ between the DOM lib and the Workers runtime types.
// Core is type-checked under both, so these narrow through `unknown`.

type DeriveBitsAlgorithm = Parameters<SubtleCrypto["deriveBits"]>[0];

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

export async function generateEcdhKeyPair(): Promise<CryptoKeyPair> {
  const pair: unknown = await crypto.subtle.generateKey(ECDH, true, ["deriveBits"]);
  return pair as CryptoKeyPair;
}

export async function exportRawKey(key: CryptoKey): Promise<Uint8Array<ArrayBuffer>> {
  const raw: unknown = await crypto.subtle.exportKey("raw", key);
  return new Uint8Array(raw as ArrayBuffer);
}

export async function ecdhSecret(
  privateKey: CryptoKey,
  publicRaw: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const publicKey = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(publicRaw),
    ECDH,
    false,
    [],
  );
  const algorithm: unknown = { name: "ECDH", public: publicKey };
  return new Uint8Array(
    await crypto.subtle.deriveBits(algorithm as DeriveBitsAlgorithm, privateKey, 256),
  );
}
