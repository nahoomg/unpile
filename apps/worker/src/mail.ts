// GET /api/mail, GET /api/mail/:id and DELETE /api/mail/:id (SPEC §4.1): each limited to the
// calling device's own sealed messages.

import { mailKey } from "./email.ts";
import { ApiError, json, noContent } from "./errors.ts";
import type { AuthedCtx } from "./router.ts";

const MAIL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function listMail(c: AuthedCtx): Promise<Response> {
  const { results } = await c.env.DB.prepare(
    "SELECT id, size, received_at FROM mail WHERE device_id = ?1 ORDER BY received_at, id",
  )
    .bind(c.device.id)
    .all<{ id: string; size: number; received_at: number }>();
  return json({
    mail: results.map((m) => ({ id: m.id, size: m.size, receivedAt: m.received_at })),
  });
}

async function ownMail(c: AuthedCtx): Promise<string | null> {
  const id = c.params.id ?? "";
  if (!MAIL_ID.test(id)) return null;
  const row = await c.env.DB.prepare("SELECT id FROM mail WHERE id = ?1 AND device_id = ?2")
    .bind(id, c.device.id)
    .first<{ id: string }>();
  return row?.id ?? null;
}

export async function getMail(c: AuthedCtx): Promise<Response> {
  const id = await ownMail(c);
  if (id === null) throw new ApiError("not_found");
  const object = await c.env.MAIL.get(mailKey(c.device.id, id));
  if (object === null) throw new ApiError("not_found");
  return new Response(object.body, {
    status: 200,
    headers: { "Content-Type": "application/octet-stream" },
  });
}

export async function deleteMail(c: AuthedCtx): Promise<Response> {
  const id = await ownMail(c);
  if (id !== null) {
    await c.env.MAIL.delete(mailKey(c.device.id, id));
    await c.env.DB.prepare("DELETE FROM mail WHERE id = ?1 AND device_id = ?2")
      .bind(id, c.device.id)
      .run();
  }
  return noContent();
}
