// POST /api/devices (SPEC §4.1, §4.2) and DELETE /api/devices/me.

import {
  deviceIdFromPublicKey,
  HEADER_DEVICE,
  importVerifyKey,
  parseDevicesRequest,
} from "@unpile/core";
import { checkSignature, checkTime, forgetDevice } from "./auth.ts";
import { bytes } from "./db.ts";
import { assertRegistrationConfig } from "./env.ts";
import { ApiError, json, noContent } from "./errors.ts";
import { log } from "./log.ts";
import { parseJson, type AuthedCtx, type Ctx } from "./router.ts";
import { verifyTurnstile } from "./turnstile.ts";

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export async function registerDevice(c: Ctx): Promise<Response> {
  assertRegistrationConfig(c.cfg);
  const req = parseDevicesRequest(parseJson(c.body));
  if (req === null) throw new ApiError("bad_request");

  const id = deviceIdFromPublicKey(req.signKeyRaw);
  if (c.req.headers.get(HEADER_DEVICE) !== id) throw new ApiError("bad_signature");
  const time = checkTime(c);
  await checkSignature(c, await importVerifyKey(req.signKey), time);
  if (!(await verifyTurnstile(c, req.turnstileToken))) throw new ApiError("turnstile_failed");

  const now = Math.floor(c.deps.now() / 1000);
  const inserted = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO devices (id, sign_key, hpke_key, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?4)",
  )
    .bind(id, JSON.stringify(req.signKey), req.hpkeKey, now)
    .run();
  if (inserted.meta.changes === 1) {
    log.event("register.ok", { created: true });
    return json({ deviceId: id }, 201);
  }

  const existing = await c.env.DB.prepare("SELECT hpke_key FROM devices WHERE id = ?1")
    .bind(id)
    .first<{ hpke_key: unknown }>();
  if (existing === null) throw new ApiError("conflict");
  if (!sameBytes(bytes(existing.hpke_key), req.hpkeKey)) throw new ApiError("conflict");
  await c.env.DB.prepare("UPDATE devices SET last_seen_at = ?1 WHERE id = ?2").bind(now, id).run();
  log.event("register.ok", { created: false });
  return json({ deviceId: id }, 200);
}

/** DELETE /api/devices/me: every row and sealed message the device has (AC7.2). */
export async function deleteDevice(c: AuthedCtx): Promise<Response> {
  const id = c.device.id;
  const prefix = `mail/${id}/`;
  let cursor: string | undefined;
  do {
    const page = await c.env.MAIL.list(cursor === undefined ? { prefix } : { prefix, cursor });
    if (page.objects.length > 0) await c.env.MAIL.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor !== undefined);
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM mail WHERE device_id = ?1").bind(id),
    db.prepare("DELETE FROM reminders WHERE device_id = ?1").bind(id),
    db.prepare("DELETE FROM intake WHERE device_id = ?1").bind(id),
    db.prepare("DELETE FROM usage_device WHERE device_id = ?1").bind(id),
    db.prepare("DELETE FROM devices WHERE id = ?1").bind(id),
  ]);
  forgetDevice(id);
  return noContent();
}
