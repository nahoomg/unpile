// POST /api/intake (SPEC §4.5): the device's private address, created on first call.

import { assertIntakeConfig } from "./env.ts";
import { ApiError, json } from "./errors.ts";
import type { AuthedCtx } from "./router.ts";

const TOKEN_ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
export const TOKEN_PATTERN = /^[0-9a-hjkmnp-tv-z]{10}$/;

/** 10 characters, each picked with `byte & 31` from random bytes (50 bits). */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let token = "";
  for (const b of bytes) token += TOKEN_ALPHABET.charAt(b & 31);
  return token;
}

export async function deviceToken(db: D1Database, deviceId: string): Promise<string | null> {
  const row = await db
    .prepare(
      "SELECT token FROM intake WHERE device_id = ?1 AND revoked_at IS NULL ORDER BY created_at LIMIT 1",
    )
    .bind(deviceId)
    .first<{ token: string }>();
  return row?.token ?? null;
}

export async function createIntake(c: AuthedCtx): Promise<Response> {
  assertIntakeConfig(c.cfg);
  const db = c.env.DB;
  let token = await deviceToken(db, c.device.id);
  for (let attempt = 0; token === null && attempt < 5; attempt++) {
    const candidate = newToken();
    const inserted = await db
      .prepare("INSERT OR IGNORE INTO intake (token, device_id, created_at) VALUES (?1, ?2, ?3)")
      .bind(candidate, c.device.id, Math.floor(c.deps.now() / 1000))
      .run();
    if (inserted.meta.changes === 1) token = candidate;
  }
  if (token === null) throw new ApiError("misconfigured");
  return json({ address: `${token}@${c.cfg.intakeDomain}` });
}
