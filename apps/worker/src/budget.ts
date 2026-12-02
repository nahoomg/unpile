// Budget accounting (SPEC §5.7): device quotas and global reservations in nano-dollars.

import type { AiState } from "@unpile/core";
import { utcDay } from "./db.ts";
import type { Config } from "./env.ts";

export const MAX_OUTPUT_TOKENS = 1200;
const PROMPT_OVERHEAD_TOKENS = 1500;

/** The most a call for `textLength` characters can cost. */
export function reservationNano(cfg: Config, textLength: number): number {
  return (
    (Math.ceil(textLength / 2) + PROMPT_OVERHEAD_TOKENS) * cfg.priceInputNano +
    MAX_OUTPUT_TOKENS * cfg.priceOutputNano
  );
}

export function actualNano(cfg: Config, inputTokens: number, outputTokens: number): number {
  return inputTokens * cfg.priceInputNano + outputTokens * cfg.priceOutputNano;
}

export async function aiStatus(
  db: D1Database,
  cfg: Config,
  deviceId: string,
  nowMs: number,
): Promise<{ state: AiState; deviceDocsLeft: number }> {
  const day = utcDay(nowMs);
  const [global, device] = await Promise.all([
    db
      .prepare("SELECT nano_usd FROM usage_global WHERE day = ?1")
      .bind(day)
      .first<{ nano_usd: number }>(),
    db
      .prepare("SELECT docs FROM usage_device WHERE day = ?1 AND device_id = ?2")
      .bind(day, deviceId)
      .first<{ docs: number }>(),
  ]);
  const used = global?.nano_usd ?? 0;
  let state: AiState = "ok";
  if (used + reservationNano(cfg, 2000) > cfg.budgetNano) state = "paused";
  else if (cfg.budgetNano - used < cfg.budgetNano / 10) state = "low";
  return { state, deviceDocsLeft: Math.max(0, cfg.deviceDailyDocs - (device?.docs ?? 0)) };
}
