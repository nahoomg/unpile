// PUT, DELETE and GET /api/reminders (SPEC §4.1).

import { MAX_REMINDERS, parseReminderRequest, REMINDER_ID } from "@unpile/core";
import { ApiError, json, noContent } from "./errors.ts";
import { parseJson, type AuthedCtx } from "./router.ts";

function reminderId(c: AuthedCtx): string {
  const id = c.params.id ?? "";
  if (!REMINDER_ID.test(id)) throw new ApiError("bad_request");
  return id;
}

export async function putReminder(c: AuthedCtx): Promise<Response> {
  const id = reminderId(c);
  const req = parseReminderRequest(parseJson(c.body));
  if (req === null) throw new ApiError("bad_request");
  const db = c.env.DB;
  const device = await db
    .prepare("SELECT push_endpoint FROM devices WHERE id = ?1")
    .bind(c.device.id)
    .first<{ push_endpoint: string | null }>();
  if (device?.push_endpoint == null) throw new ApiError("no_push");
  const others = await db
    .prepare("SELECT COUNT(*) AS n FROM reminders WHERE device_id = ?1 AND id != ?2")
    .bind(c.device.id, id)
    .first<{ n: number }>();
  if ((others?.n ?? 0) >= MAX_REMINDERS) throw new ApiError("too_many");
  await db
    .prepare(
      `INSERT INTO reminders (device_id, id, send_at, payload, ttl, urgency, attempts)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)
       ON CONFLICT (device_id, id) DO UPDATE SET
         send_at = excluded.send_at, payload = excluded.payload, ttl = excluded.ttl,
         urgency = excluded.urgency, attempts = 0`,
    )
    .bind(c.device.id, id, req.sendAt, req.payload, req.ttl, req.urgency)
    .run();
  return noContent();
}

export async function deleteReminder(c: AuthedCtx): Promise<Response> {
  const id = reminderId(c);
  await c.env.DB.prepare("DELETE FROM reminders WHERE device_id = ?1 AND id = ?2")
    .bind(c.device.id, id)
    .run();
  return noContent();
}

export async function listReminders(c: AuthedCtx): Promise<Response> {
  const { results } = await c.env.DB.prepare(
    "SELECT id, send_at FROM reminders WHERE device_id = ?1 ORDER BY send_at, id",
  )
    .bind(c.device.id)
    .all<{ id: string; send_at: number }>();
  return json({ reminders: results.map((r) => ({ id: r.id, sendAt: r.send_at })) });
}
