// Calls Gemini through deps.fetch (SPEC §5.2): a 25 s timeout, one retry for 5xx or a network
// error, no retry for 429. The API key goes only in the x-goog-api-key header.

import {
  buildGeminiRequest,
  GEMINI_TIMEOUT_MS,
  geminiHeaders,
  geminiUrl,
  parseGeminiResponse,
  type Extraction,
  type Locale,
  type Usage,
} from "@unpile/core";
import type { Config } from "./env.ts";
import type { LogEnum } from "./log.ts";
import type { Deps } from "./router.ts";

const RETRY_DELAY_MS = 500;

export class ModelError extends Error {
  readonly code: "model_unavailable" | "model_bad_output";
  readonly reason: LogEnum;
  readonly status: number;

  constructor(code: "model_unavailable" | "model_bad_output", reason: LogEnum, status = 0) {
    super(code);
    this.code = code;
    this.reason = reason;
    this.status = status;
  }
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
}

export async function callGemini(
  cfg: Config,
  deps: Deps,
  text: string,
  locale: Locale,
): Promise<{ result: Extraction; usage: Usage }> {
  const body = JSON.stringify(buildGeminiRequest(text, locale));
  const timeoutMs = deps.geminiTimeoutMs ?? GEMINI_TIMEOUT_MS;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await deps.fetch(geminiUrl(cfg.geminiModel), {
        method: "POST",
        headers: geminiHeaders(cfg.geminiApiKey),
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (isTimeout(err)) throw new ModelError("model_unavailable", "timeout");
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        continue;
      }
      throw new ModelError("model_unavailable", "network");
    }
    if (res.status >= 500 && attempt === 0) {
      await res.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new ModelError("model_unavailable", "http", res.status);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new ModelError("model_bad_output", "bad_json");
    }
    const parsed = parseGeminiResponse(json);
    if (!parsed.ok) throw new ModelError("model_bad_output", parsed.reason);
    return { result: parsed.result, usage: parsed.usage };
  }
}
