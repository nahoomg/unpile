// VAPID tokens (RFC 8292, SPEC §7.3): ES256 JWTs signed with WebCrypto (raw r||s).

import { toB64u, utf8 } from "./b64.ts";

export const VAPID_TOKEN_LIFETIME_S = 43_200;

export async function importVapidPrivateKey(jwkJson: string): Promise<CryptoKey> {
  const jwk = JSON.parse(jwkJson) as JsonWebKey;
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
  ]);
}

export async function vapidJwt(
  privateKey: CryptoKey,
  audience: string,
  subject: string,
  nowSeconds: number,
): Promise<string> {
  const header = toB64u(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = toB64u(
    utf8(JSON.stringify({ aud: audience, exp: nowSeconds + VAPID_TOKEN_LIFETIME_S, sub: subject })),
  );
  const input = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    utf8(input),
  );
  return `${input}.${toB64u(new Uint8Array(signature))}`;
}

export function vapidAuthorization(jwt: string, publicKey: string): string {
  return `vapid t=${jwt}, k=${publicKey}`;
}
