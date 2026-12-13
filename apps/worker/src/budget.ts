// Budget accounting (SPEC §5.7): device quotas and global reservations in nano-dollars.

import { MAX_OUTPUT_TOKENS, type AiState } from "@unpile/core";
import { utcDay } from "./db.ts";
import type { Config } from "./env.ts";
import { ApiError, secondsToUtcMidnight } from "./errors.ts";

const PROMPT_OVERHEAD_TOKENS = 1500;

/** The most a call for `textLength` characters can cost. */
export function reservationNano(cfg: Config, textLength: number): number {
  return (
    (Math.ceil(textLength / 2) + PROMPT_OVERHEAD_TOKENS) * cfg.priceInputNano +
    MAX_OUTPUT_TOKENS * cfg.priceOutputNano
  );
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

export interface Reservation {
  day: string;
  deviceId: string;
  nano: number;
}

/**
 * Takes one of the device's daily extractions, then reserves the most the call can cost
 * (SPEC §5.7). Both happen before the model is called.
 */
export async function reserve(
  db: D1Database,
  cfg: Config,
  deviceId: string,
  textLength: number,
  nowMs: number,
): Promise<Reservation> {
  const day = utcDay(nowMs);
  const [, quota] = await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO usage_device (day, device_id, docs) VALUES (?1, ?2, 0)")
      .bind(day, deviceId),
    db
      .prepare(
        "UPDATE usage_device SET docs = docs + 1 WHERE day = ?1 AND device_id = ?2 AND docs < ?3",
      )
      .bind(day, deviceId, cfg.deviceDailyDocs),
  ]);
  if ((quota?.meta.changes ?? 0) === 0) {
    throw new ApiError("device_quota", { retryAfter: secondsToUtcMidnight(nowMs) });
  }

  const nano = reservationNano(cfg, textLength);
  const [, budget] = await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO usage_global (day, nano_usd, docs) VALUES (?1, 0, 0)")
      .bind(day),
    db
      .prepare(
        "UPDATE usage_global SET nano_usd = nano_usd + ?2, docs = docs + 1 WHERE day = ?1 AND nano_usd + ?2 <= ?3",
      )
      .bind(day, nano, cfg.budgetNano),
  ]);
  if ((budget?.meta.changes ?? 0) === 0) {
    await giveBackDevice(db, day, deviceId);
    throw new ApiError("budget_exhausted", { retryAfter: secondsToUtcMidnight(nowMs) });
  }
  return { day, deviceId, nano };
}

async function giveBackDevice(db: D1Database, day: string, deviceId: string): Promise<void> {
  await db
    .prepare(
      "UPDATE usage_device SET docs = docs - 1 WHERE day = ?1 AND device_id = ?2 AND docs > 0",
    )
    .bind(day, deviceId)
    .run();
}

/** After a successful call, the actual cost replaces the reservation. */
export async function settle(db: D1Database, r: Reservation, actual: number): Promise<void> {
  await db
    .prepare("UPDATE usage_global SET nano_usd = nano_usd - ?2 + ?3 WHERE day = ?1")
    .bind(r.day, r.nano, actual)
    .run();
}

/** After a failed call, the reservation and the device's count are given back. */
export async function refund(db: D1Database, r: Reservation): Promise<void> {
  await db.batch([
    db
      .prepare("UPDATE usage_global SET nano_usd = nano_usd - ?2, docs = docs - 1 WHERE day = ?1")
      .bind(r.day, r.nano),
    db
      .prepare(
        "UPDATE usage_device SET docs = docs - 1 WHERE day = ?1 AND device_id = ?2 AND docs > 0",
      )
      .bind(r.day, r.deviceId),
  ]);
}
