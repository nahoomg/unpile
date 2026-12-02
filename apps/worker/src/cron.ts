// The scheduled run (SPEC §7.3): send due reminders, then delete expired mail and old usage rows.

import type { Urgency } from "@unpile/core";
import { bytes, utcDayBefore } from "./db.ts";
import { mailKey } from "./email.ts";
import { pushConfigured, readConfig } from "./env.ts";
import { log } from "./log.ts";
import { sendPush, VapidSigner } from "./push.ts";
import type { Deps } from "./router.ts";

const BATCH = 200;
const MAX_ATTEMPTS = 6;
const BACKOFF_S = 900;
const USAGE_DAYS = 35;
export const MAIL_DAYS = 30;

interface DueRow {
  device_id: string;
  id: string;
  payload: unknown;
  ttl: number;
  urgency: Urgency;
  attempts: number;
  push_endpoint: string;
}

export async function sendDueReminders(env: Env, deps: Deps): Promise<void> {
  const cfg = readConfig(env);
  if (!pushConfigured(cfg)) return;
  const db = env.DB;
  const now = Math.floor(deps.now() / 1000);
  const { results } = await db
    .prepare(
      `SELECT r.device_id, r.id, r.payload, r.ttl, r.urgency, r.attempts, d.push_endpoint
       FROM reminders r JOIN devices d ON d.id = r.device_id
       WHERE r.send_at <= ?1 AND d.push_endpoint IS NOT NULL
       ORDER BY r.send_at, r.device_id, r.id LIMIT ?2`,
    )
    .bind(now, BATCH)
    .all<DueRow>();

  const signer = new VapidSigner(cfg, deps);
  const expired = new Set<string>();
  let sent = 0;
  for (const row of results) {
    if (expired.has(row.device_id)) continue;
    const status = await sendPush(
      cfg,
      deps,
      signer,
      row.push_endpoint,
      bytes(row.payload),
      row.ttl,
      row.urgency,
    );
    const remove = db
      .prepare("DELETE FROM reminders WHERE device_id = ?1 AND id = ?2")
      .bind(row.device_id, row.id);
    if (status === 200 || status === 201 || status === 202) {
      sent++;
      await remove.run();
    } else if (status === 404 || status === 410) {
      expired.add(row.device_id);
      await db.batch([
        db.prepare("UPDATE devices SET push_endpoint = NULL WHERE id = ?1").bind(row.device_id),
        db.prepare("DELETE FROM reminders WHERE device_id = ?1").bind(row.device_id),
      ]);
      log.event("push.expired", { status });
    } else if (status === 0 || status === 429 || status >= 500) {
      const attempts = row.attempts + 1;
      if (attempts >= MAX_ATTEMPTS) {
        await remove.run();
      } else {
        await db
          .prepare(
            "UPDATE reminders SET attempts = ?1, send_at = ?2 WHERE device_id = ?3 AND id = ?4",
          )
          .bind(attempts, now + BACKOFF_S * attempts, row.device_id, row.id)
          .run();
      }
      log.event("push.retry", { status, attempts });
    } else {
      await remove.run();
      log.event("push.rejected", { status });
    }
  }
  if (results.length > 0) log.event("push.sent", { sent, due: results.length });
}

/** Deletes sealed mail older than 30 days, object and row. */
export async function expireMail(env: Env, deps: Deps): Promise<void> {
  const cutoff = Math.floor(deps.now() / 1000) - MAIL_DAYS * 86_400;
  const { results } = await env.DB.prepare(
    "SELECT id, device_id FROM mail WHERE received_at < ?1 ORDER BY received_at LIMIT 500",
  )
    .bind(cutoff)
    .all<{ id: string; device_id: string }>();
  if (results.length === 0) return;
  await env.MAIL.delete(results.map((m) => mailKey(m.device_id, m.id)));
  await env.DB.batch(
    results.map((m) => env.DB.prepare("DELETE FROM mail WHERE id = ?1").bind(m.id)),
  );
}

export async function cleanUp(env: Env, deps: Deps): Promise<void> {
  await expireMail(env, deps);
  const cutoff = utcDayBefore(deps.now(), USAGE_DAYS);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM usage_device WHERE day < ?1").bind(cutoff),
    env.DB.prepare("DELETE FROM usage_global WHERE day < ?1").bind(cutoff),
  ]);
}

export async function runCron(env: Env, deps: Deps): Promise<void> {
  await sendDueReminders(env, deps);
  await cleanUp(env, deps);
}
