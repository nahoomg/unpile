// Small D1 helpers shared by the routes.

import type { Device } from "./router.ts";

/** D1 returns BLOBs as arrays of numbers or ArrayBuffers, depending on the path. */
export function bytes(value: unknown): Uint8Array<ArrayBuffer> {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return Uint8Array.from(value);
  if (Array.isArray(value)) return Uint8Array.from(value as number[]);
  throw new Error("Expected a BLOB");
}

interface DeviceRow {
  id: string;
  sign_key: string;
  hpke_key: unknown;
  last_seen_at: number;
  push_endpoint: string | null;
}

export async function loadDevice(db: D1Database, id: string): Promise<Device | null> {
  const row = await db
    .prepare(
      "SELECT id, sign_key, hpke_key, last_seen_at, push_endpoint FROM devices WHERE id = ?1",
    )
    .bind(id)
    .first<DeviceRow>();
  if (row === null) return null;
  return {
    id: row.id,
    signKey: JSON.parse(row.sign_key) as JsonWebKey,
    hpkeKey: bytes(row.hpke_key),
    lastSeenAt: row.last_seen_at,
    pushEndpoint: row.push_endpoint,
  };
}

/** The UTC date as YYYY-MM-DD. */
export function utcDay(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** The UTC date `days` before `nowMs`. */
export function utcDayBefore(nowMs: number, days: number): string {
  return utcDay(nowMs - days * 86_400_000);
}
