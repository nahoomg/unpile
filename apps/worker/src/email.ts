// The email() handler (SPEC §4.5): check the address, size and quota before reading, read the
// one-shot stream once with a cap, HPKE-seal it to the device, then store only ciphertext.
// The message is never parsed on the server.

import { sealMail } from "@unpile/core";
import { bytes } from "./db.ts";
import { pushConfigured, readConfig } from "./env.ts";
import { TOKEN_PATTERN } from "./intake.ts";
import { log } from "./log.ts";
import { sendPush, VapidSigner } from "./push.ts";
import type { Deps } from "./router.ts";

export const MAX_MAIL_BYTES = 15 * 1024 * 1024;
export const MAX_PENDING_MAIL = 100;
export const MAX_PENDING_BYTES = 200 * 1024 * 1024;
export const NEW_MAIL_PUSH_EVERY_S = 1800;

export const REJECT_UNKNOWN = "Unknown address";
export const REJECT_TOO_LARGE = "Message too large (limit 15 MB)";
export const REJECT_FULL = "Mailbox full";

export function mailKey(deviceId: string, mailId: string): string {
  return `mail/${deviceId}/${mailId}`;
}

/** Reads a stream up to `cap` bytes; returns null if it holds more. */
async function readCapped(
  stream: ReadableStream<Uint8Array>,
  cap: number,
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const chunk of chunks) {
    out.set(chunk, o);
    o += chunk.byteLength;
  }
  return out;
}

interface Recipient {
  device_id: string;
  hpke_key: unknown;
}

export async function handleEmail(
  message: ForwardableEmailMessage,
  env: Env,
  exec: ExecutionContext,
  deps: Deps,
): Promise<void> {
  const cfg = readConfig(env);
  const to = message.to.trim().toLowerCase();
  const at = to.lastIndexOf("@");
  const local = to.slice(0, at);
  const domain = to.slice(at + 1);
  if (
    cfg.intakeDomain === "" ||
    at < 0 ||
    domain !== cfg.intakeDomain ||
    !TOKEN_PATTERN.test(local)
  ) {
    log.event("mail.rejected", { reason: "unknown_address" });
    message.setReject(REJECT_UNKNOWN);
    return;
  }
  const db = env.DB;
  const recipient = await db
    .prepare(
      `SELECT i.device_id, d.hpke_key FROM intake i JOIN devices d ON d.id = i.device_id
       WHERE i.token = ?1 AND i.revoked_at IS NULL`,
    )
    .bind(local)
    .first<Recipient>();
  if (recipient === null) {
    log.event("mail.rejected", { reason: "unknown_address" });
    message.setReject(REJECT_UNKNOWN);
    return;
  }
  if (message.rawSize > MAX_MAIL_BYTES) {
    log.event("mail.rejected", { reason: "too_large" });
    message.setReject(REJECT_TOO_LARGE);
    return;
  }
  const pending = await db
    .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS total FROM mail WHERE device_id = ?1")
    .bind(recipient.device_id)
    .first<{ n: number; total: number }>();
  if ((pending?.n ?? 0) >= MAX_PENDING_MAIL || (pending?.total ?? 0) >= MAX_PENDING_BYTES) {
    log.event("mail.rejected", { reason: "mailbox_full" });
    message.setReject(REJECT_FULL);
    return;
  }

  const raw = await readCapped(message.raw, MAX_MAIL_BYTES);
  if (raw === null) {
    log.event("mail.rejected", { reason: "too_large" });
    message.setReject(REJECT_TOO_LARGE);
    return;
  }
  const sealed = await sealMail(bytes(recipient.hpke_key), raw);
  raw.fill(0);
  const mailId = crypto.randomUUID();
  await env.MAIL.put(mailKey(recipient.device_id, mailId), sealed);
  await db
    .prepare("INSERT INTO mail (id, device_id, size, received_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(mailId, recipient.device_id, sealed.byteLength, Math.floor(deps.now() / 1000))
    .run();
  log.event("mail.accepted", { bytes: sealed.byteLength });
  exec.waitUntil(newMailPush(env, deps, recipient.device_id));
}

/** The device's own encrypted new-mail push, at most once per 30 minutes (SPEC §7.3). */
export async function newMailPush(env: Env, deps: Deps, deviceId: string): Promise<void> {
  const cfg = readConfig(env);
  if (!pushConfigured(cfg)) return;
  const now = Math.floor(deps.now() / 1000);
  const claimed = await env.DB.prepare(
    `UPDATE devices SET newmail_sent_at = ?1
     WHERE id = ?2 AND push_endpoint IS NOT NULL AND newmail_payload IS NOT NULL
       AND (newmail_sent_at IS NULL OR newmail_sent_at <= ?3)`,
  )
    .bind(now, deviceId, now - NEW_MAIL_PUSH_EVERY_S)
    .run();
  if (claimed.meta.changes !== 1) return;
  const device = await env.DB.prepare(
    "SELECT push_endpoint, newmail_payload FROM devices WHERE id = ?1",
  )
    .bind(deviceId)
    .first<{ push_endpoint: string | null; newmail_payload: unknown }>();
  if (device?.push_endpoint == null || device.newmail_payload == null) return;
  const status = await sendPush(
    cfg,
    deps,
    new VapidSigner(cfg, deps),
    device.push_endpoint,
    bytes(device.newmail_payload),
    86_400,
    "normal",
  );
  if (status === 404 || status === 410) {
    await env.DB.batch([
      env.DB.prepare("UPDATE devices SET push_endpoint = NULL WHERE id = ?1").bind(deviceId),
      env.DB.prepare("DELETE FROM reminders WHERE device_id = ?1").bind(deviceId),
    ]);
  }
  log.event("push.sent", { kind: "newmail", status });
}
