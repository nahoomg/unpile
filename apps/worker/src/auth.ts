// Signed-request auth (SPEC §4.2): device lookup, time window, signature, last-seen updates.

import {
  HEADER_DEVICE,
  HEADER_SIGNATURE,
  HEADER_TIME,
  importVerifyKey,
  MAX_CLOCK_SKEW_S,
  verifyRequest,
  type PublicJwk,
} from "@unpile/core";
import { loadDevice } from "./db.ts";
import { ApiError } from "./errors.ts";
import type { AuthedCtx, Ctx, Device } from "./router.ts";

const CACHE_MS = 60_000;
const LAST_SEEN_EVERY_S = 3600;

interface Cached {
  device: Device;
  key: CryptoKey;
  at: number;
}

/** Public sign keys, cached per isolate for 60 s. */
const cache = new Map<string, Cached>();

export function forgetDevice(id: string): void {
  cache.delete(id);
}

async function lookup(c: Ctx, id: string): Promise<Cached | null> {
  const now = c.deps.now();
  const hit = cache.get(id);
  if (hit !== undefined && now - hit.at < CACHE_MS) return hit;
  cache.delete(id);
  const device = await loadDevice(c.env.DB, id);
  if (device === null) return null;
  const entry = { device, key: await importVerifyKey(device.signKey as PublicJwk), at: now };
  cache.set(id, entry);
  return entry;
}

/** Parses the time header and checks it against the server clock. */
export function checkTime(c: Ctx): string {
  const time = c.req.headers.get(HEADER_TIME) ?? "";
  if (!/^\d{1,12}$/.test(time)) throw new ApiError("stale_time");
  const skew = Math.abs(Math.floor(c.deps.now() / 1000) - Number(time));
  if (skew > MAX_CLOCK_SKEW_S) throw new ApiError("stale_time");
  return time;
}

/** Checks the signature over the canonical string rebuilt from the request. */
export async function checkSignature(c: Ctx, key: CryptoKey, time: string): Promise<void> {
  const signature = c.req.headers.get(HEADER_SIGNATURE) ?? "";
  const pathAndQuery = c.url.pathname + c.url.search;
  const ok = await verifyRequest(key, signature, c.req.method, pathAndQuery, time, c.body);
  if (!ok) throw new ApiError("bad_signature");
}

export async function requireDevice(c: Ctx): Promise<AuthedCtx> {
  const id = c.req.headers.get(HEADER_DEVICE) ?? "";
  if (!/^[0-9a-z]{16}$/.test(id)) throw new ApiError("unknown_device");
  const entry = await lookup(c, id);
  if (entry === null) throw new ApiError("unknown_device");
  const time = checkTime(c);
  await checkSignature(c, entry.key, time);

  const nowS = Math.floor(c.deps.now() / 1000);
  if (nowS - entry.device.lastSeenAt >= LAST_SEEN_EVERY_S) {
    entry.device.lastSeenAt = nowS;
    c.exec.waitUntil(
      c.env.DB.prepare("UPDATE devices SET last_seen_at = ?1 WHERE id = ?2").bind(nowS, id).run(),
    );
  }
  return { ...c, device: entry.device };
}
