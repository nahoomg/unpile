// GET /api/__test/reminders: only when ENVIRONMENT is `test` (SPEC §4.1, §9.5).

import { toHex } from "@unpile/core";
import { bytes } from "./db.ts";
import { ApiError, json } from "./errors.ts";
import type { Ctx } from "./router.ts";

export async function testReminders(c: Ctx): Promise<Response> {
  if (c.cfg.environment !== "test") throw new ApiError("not_found");
  const { results } = await c.env.DB.prepare(
    "SELECT device_id, id, send_at, payload FROM reminders ORDER BY send_at, device_id, id",
  ).all<{ device_id: string; id: string; send_at: number; payload: unknown }>();
  return json({
    rows: results.map((r) => ({
      deviceId: r.device_id,
      id: r.id,
      sendAt: r.send_at,
      payloadHex: toHex(bytes(r.payload)),
    })),
  });
}
