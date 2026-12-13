// Typed reader for vars and secrets, and the production guardrails (SPEC §4.4, §9.5).

import { ApiError } from "./errors.ts";

export type Environment = "production" | "development" | "test";

export interface Config {
  environment: Environment;
  modelProvider: "gemini" | "fixture";
  geminiModel: string;
  priceInputNano: number;
  priceOutputNano: number;
  budgetNano: number;
  deviceDailyDocs: number;
  intakeDomain: string;
  vapidPublicKey: string;
  vapidSubject: string;
  vapidPrivateJwk: string;
  turnstileSiteKey: string;
  turnstileSecret: string;
  geminiApiKey: string;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function int(value: unknown, fallback: number): number {
  const n = Number(str(value));
  return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}

export function readConfig(env: Env): Config {
  const environment = str(env.ENVIRONMENT);
  return {
    // Anything unexpected is treated as production, the strictest setting.
    environment:
      environment === "development" || environment === "test" ? environment : "production",
    modelProvider: str(env.MODEL_PROVIDER) === "fixture" ? "fixture" : "gemini",
    geminiModel: str(env.GEMINI_MODEL) || "gemini-3.5-flash-lite",
    priceInputNano: int(env.PRICE_INPUT_NANO_PER_TOKEN, 300),
    priceOutputNano: int(env.PRICE_OUTPUT_NANO_PER_TOKEN, 2500),
    budgetNano: int(env.GLOBAL_DAILY_BUDGET_NANO, 500_000_000),
    deviceDailyDocs: int(env.DEVICE_DAILY_DOCS, 20),
    intakeDomain: str(env.INTAKE_DOMAIN).toLowerCase(),
    vapidPublicKey: str(env.VAPID_PUBLIC_KEY),
    vapidSubject: str(env.VAPID_SUBJECT),
    vapidPrivateJwk: str(env.VAPID_PRIVATE_JWK),
    turnstileSiteKey: str(env.TURNSTILE_SITE_KEY),
    turnstileSecret: str(env.TURNSTILE_SECRET),
    geminiApiKey: str(env.GEMINI_API_KEY),
  };
}

export const isProduction = (cfg: Config): boolean => cfg.environment === "production";

const TURNSTILE_TEST_SECRETS = ["1x0000", "2x0000", "3x0000"];

/** Extraction needs the real model in production. */
export function assertExtractionConfig(cfg: Config): void {
  if (!isProduction(cfg)) return;
  if (cfg.modelProvider !== "gemini" || cfg.geminiApiKey === "")
    throw new ApiError("misconfigured");
}

/** Registration needs a real Turnstile secret in production. */
export function assertRegistrationConfig(cfg: Config): void {
  if (!isProduction(cfg)) return;
  const secret = cfg.turnstileSecret;
  if (secret === "" || TURNSTILE_TEST_SECRETS.some((p) => secret.startsWith(p))) {
    throw new ApiError("misconfigured");
  }
}

/** Push routes need both VAPID values in every environment. */
export function pushConfigured(cfg: Config): boolean {
  return cfg.vapidPublicKey !== "" && cfg.vapidPrivateJwk !== "" && cfg.vapidSubject !== "";
}

export function assertPushConfig(cfg: Config): void {
  if (!pushConfigured(cfg)) throw new ApiError("misconfigured");
}

export function assertIntakeConfig(cfg: Config): void {
  if (cfg.intakeDomain === "") throw new ApiError("misconfigured");
}

/** The Turnstile dev skip works only outside production with an empty secret. */
export function turnstileDevSkip(cfg: Config): boolean {
  return !isProduction(cfg) && cfg.turnstileSecret === "";
}
