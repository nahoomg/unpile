// Prints a fresh VAPID key pair (SPEC §13.1): the public key for wrangler.jsonc, and the
// private JWK for `wrangler secret put VAPID_PRIVATE_JWK`.

import { webcrypto } from "node:crypto";

const pair = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
  "sign",
  "verify",
]);
const publicKey = Buffer.from(await webcrypto.subtle.exportKey("raw", pair.publicKey)).toString(
  "base64url",
);
const jwk = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
const privateJwk = JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d });

console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_JWK='${privateJwk}'`);
