// GET /api/status (SPEC §4.4).

import type { PushState, StatusResponse } from "@unpile/core";
import { aiStatus } from "./budget.ts";
import { json } from "./errors.ts";
import type { AuthedCtx } from "./router.ts";

export async function intakeAddress(c: AuthedCtx): Promise<string | null> {
  if (c.cfg.intakeDomain === "") return null;
  const row = await c.env.DB.prepare(
    "SELECT token FROM intake WHERE device_id = ?1 AND revoked_at IS NULL ORDER BY created_at LIMIT 1",
  )
    .bind(c.device.id)
    .first<{ token: string }>();
  return row === null ? null : `${row.token}@${c.cfg.intakeDomain}`;
}

export async function getStatus(c: AuthedCtx): Promise<Response> {
  const db = c.env.DB;
  const [ai, push, address, mail] = await Promise.all([
    aiStatus(db, c.cfg, c.device.id, c.deps.now()),
    db
      .prepare(
        "SELECT push_endpoint IS NOT NULL AS has_endpoint, newmail_payload IS NOT NULL AS has_payload FROM devices WHERE id = ?1",
      )
      .bind(c.device.id)
      .first<{ has_endpoint: number; has_payload: number }>(),
    intakeAddress(c),
    db
      .prepare("SELECT COUNT(*) AS n FROM mail WHERE device_id = ?1")
      .bind(c.device.id)
      .first<{ n: number }>(),
  ]);
  // A cleared endpoint with a kept new-mail payload means the push service said 404 or 410.
  let state: PushState = "none";
  if (push?.has_endpoint === 1) state = "ok";
  else if (push?.has_payload === 1) state = "expired";
  const body: StatusResponse = {
    ai,
    push: { state },
    intake: { address },
    mail: { pending: mail?.n ?? 0 },
  };
  return json(body);
}
