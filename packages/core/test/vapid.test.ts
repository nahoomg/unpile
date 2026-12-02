import { createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fromB64u, toB64u } from "../src/b64.ts";
import { importVapidPrivateKey, vapidAuthorization, vapidJwt } from "../src/vapid.ts";

describe("AC6.2 VAPID tokens", () => {
  it("AC6.2 builds ES256 JWTs whose signatures verify with node:crypto", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));
    const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const key = await importVapidPrivateKey(privateJwk);
    const now = 1_797_757_200;
    const jwt = await vapidJwt(
      key,
      "https://fcm.googleapis.com",
      "mailto:dev@example.invalid",
      now,
    );
    const [header, claims, signature] = jwt.split(".");
    if (header === undefined || claims === undefined || signature === undefined) {
      throw new Error("Expected three segments");
    }
    expect(JSON.parse(Buffer.from(fromB64u(header)).toString())).toEqual({
      typ: "JWT",
      alg: "ES256",
    });
    expect(JSON.parse(Buffer.from(fromB64u(claims)).toString())).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: now + 43200,
      sub: "mailto:dev@example.invalid",
    });
    for (const segment of [header, claims, signature]) expect(segment).toMatch(/^[\w-]+$/);
    const sig = fromB64u(signature);
    expect(sig).toHaveLength(64);
    const publicKey = createPublicKey({
      key: await crypto.subtle.exportKey("jwk", pair.publicKey),
      format: "jwk",
    });
    const ok = verify(
      "sha256",
      Buffer.from(`${header}.${claims}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      sig,
    );
    expect(ok).toBe(true);
    expect(vapidAuthorization(jwt, toB64u(publicRaw))).toBe(
      `vapid t=${jwt}, k=${toB64u(publicRaw)}`,
    );
  });
});
