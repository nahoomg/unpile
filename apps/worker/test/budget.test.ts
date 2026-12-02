import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { aiStatus, refund, reservationNano, reserve, settle } from "../src/budget.ts";
import { readConfig } from "../src/env.ts";
import { ApiError } from "../src/errors.ts";

const cfg = readConfig(env);

async function global(day: string) {
  return env.DB.prepare("SELECT nano_usd, docs FROM usage_global WHERE day = ?1")
    .bind(day)
    .first<{ nano_usd: number; docs: number }>();
}

async function deviceDocs(day: string, id: string) {
  const row = await env.DB.prepare(
    "SELECT docs FROM usage_device WHERE day = ?1 AND device_id = ?2",
  )
    .bind(day, id)
    .first<{ docs: number }>();
  return row?.docs ?? 0;
}

describe("budget accounting", () => {
  it("reserves (ceil(len/2) + 1500) × input + 1200 × output nano-dollars", () => {
    expect(reservationNano(cfg, 4001)).toBe((2001 + 1500) * 300 + 1200 * 2500);
  });

  it("reserves, settles to the actual cost, and refunds", async () => {
    const now = Date.UTC(2032, 5, 1, 10);
    const r = await reserve(env.DB, cfg, "budgetdevice0001", 2000, now);
    expect(r.day).toBe("2032-06-01");
    expect(await global("2032-06-01")).toEqual({ nano_usd: r.nano, docs: 1 });
    expect(await deviceDocs("2032-06-01", "budgetdevice0001")).toBe(1);
    await settle(env.DB, r, 1234);
    expect(await global("2032-06-01")).toEqual({ nano_usd: 1234, docs: 1 });

    const second = await reserve(env.DB, cfg, "budgetdevice0001", 2000, now);
    await refund(env.DB, second);
    expect(await global("2032-06-01")).toEqual({ nano_usd: 1234, docs: 1 });
    expect(await deviceDocs("2032-06-01", "budgetdevice0001")).toBe(1);
  });

  it("stops at the device quota with seconds to UTC midnight", async () => {
    const now = Date.UTC(2032, 5, 2, 23, 0);
    for (let i = 0; i < 20; i++) await reserve(env.DB, cfg, "budgetdevice0002", 100, now);
    const err = await reserve(env.DB, cfg, "budgetdevice0002", 100, now).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("device_quota");
    expect((err as ApiError).retryAfter).toBe(3600);
  });

  it("stops at the global budget and gives the device count back", async () => {
    const now = Date.UTC(2032, 5, 3, 12);
    await env.DB.prepare("INSERT INTO usage_global (day, nano_usd, docs) VALUES (?1, ?2, 0)")
      .bind("2032-06-03", cfg.budgetNano - 100)
      .run();
    const err = await reserve(env.DB, cfg, "budgetdevice0003", 100, now).catch((e: unknown) => e);
    expect((err as ApiError).code).toBe("budget_exhausted");
    expect(await deviceDocs("2032-06-03", "budgetdevice0003")).toBe(0);
    expect((await aiStatus(env.DB, cfg, "budgetdevice0003", now)).state).toBe("paused");
  });

  it("reports low under 10 % of the budget, and docs left for the device", async () => {
    const now = Date.UTC(2032, 5, 4, 12);
    await env.DB.prepare("INSERT INTO usage_global (day, nano_usd, docs) VALUES (?1, ?2, 0)")
      .bind("2032-06-04", Math.floor(cfg.budgetNano * 0.95))
      .run();
    await reserve(env.DB, cfg, "budgetdevice0004", 100, now);
    expect(await aiStatus(env.DB, cfg, "budgetdevice0004", now)).toEqual({
      state: "low",
      deviceDocsLeft: 19,
    });
  });
});
