// The device identity: a recovery secret, keys derived from it, and registration (SPEC §9.2).

import {
  deriveKeyMaterial,
  deviceIdFromPublicKey,
  generateSecret,
  importDeviceKeys,
  parseDevicesResponse,
  publicJwkFromRaw,
  recoveryCodeFromSecret,
  secretFromRecoveryCode,
  toB64u,
} from "@unpile/core";
import { ApiError, getConfig, signedFetch } from "./api.ts";
import { getIdentity, putIdentity, type IdentityRecord } from "./db.ts";
import { turnstileToken } from "./turnstile.ts";

async function identityFromSecret(secret: Uint8Array): Promise<IdentityRecord> {
  const material = deriveKeyMaterial(secret);
  const keys = await importDeviceKeys(material);
  // The raw scalars are no longer needed once they're inside non-extractable CryptoKeys.
  material.signPrivate.fill(0);
  material.hpkePrivate.fill(0);
  material.backupKey.fill(0);
  return {
    recoveryCode: recoveryCodeFromSecret(secret),
    deviceId: deviceIdFromPublicKey(material.signPublic),
    signPrivate: keys.signPrivate,
    signPublic: material.signPublic,
    hpkePrivate: keys.hpkePrivate,
    hpkePublic: keys.hpkePublic,
    hpkePublicRaw: material.hpkePublic,
    backupKey: keys.backupKey,
    registeredAt: null,
    codeSavedAt: null,
  };
}

async function register(identity: IdentityRecord): Promise<IdentityRecord> {
  const config = await getConfig();
  const token = await turnstileToken(config.turnstileSiteKey);
  const res = await signedFetch(
    "POST",
    "/api/devices",
    {
      signKey: publicJwkFromRaw(identity.signPublic),
      hpkeKey: toB64u(identity.hpkePublicRaw),
      turnstileToken: token,
    },
    { allowUnregistered: true },
  );
  const body = parseDevicesResponse(await res.json().catch(() => null));
  if (body?.deviceId !== identity.deviceId) throw new ApiError("bad_response", res.status);
  const registered = { ...identity, registeredAt: Date.now() };
  await putIdentity(registered);
  return registered;
}

let pending: Promise<IdentityRecord> | null = null;

/** Creates the identity on first need and registers it with the server. */
export function ensureIdentity(): Promise<IdentityRecord> {
  pending ??= (async () => {
    let identity = await getIdentity();
    if (identity === null) {
      identity = await identityFromSecret(generateSecret());
      await putIdentity(identity);
    }
    if (identity.registeredAt === null) identity = await register(identity);
    return identity;
  })().finally(() => {
    pending = null;
  });
  return pending;
}

/** Creates the identity on the device only, without contacting the server. */
export async function ensureLocalIdentity(): Promise<IdentityRecord> {
  const existing = await getIdentity();
  if (existing !== null) return existing;
  const identity = await identityFromSecret(generateSecret());
  await putIdentity(identity);
  return identity;
}

/** Replaces this device's identity with the one from a recovery code, and registers it. */
export async function restoreFromCode(code: string): Promise<IdentityRecord | null> {
  const secret = secretFromRecoveryCode(code);
  if (secret === null) return null;
  const identity = { ...(await identityFromSecret(secret)), codeSavedAt: Date.now() };
  await putIdentity(identity);
  return register(identity);
}

export async function recoveryCode(): Promise<string | null> {
  return (await getIdentity())?.recoveryCode ?? null;
}

export async function markCodeSaved(): Promise<void> {
  const identity = await getIdentity();
  if (identity !== null) await putIdentity({ ...identity, codeSavedAt: Date.now() });
}
