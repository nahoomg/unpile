// POST /api/extract (SPEC §4.1, §5.7): validate, take the quota and reservation, call the model,
// then settle or refund. Neither the text nor the result is stored or logged.

import { costNano, parseExtractRequest, type Extraction, type Usage } from "@unpile/core";
import { refund, reserve, settle } from "./budget.ts";
import { assertExtractionConfig } from "./env.ts";
import { ApiError, json } from "./errors.ts";
import { fixtureExtract } from "./fixture-model.ts";
import { callGemini, ModelError } from "./gemini-client.ts";
import { log } from "./log.ts";
import { parseJson, type AuthedCtx } from "./router.ts";

export async function extract(c: AuthedCtx): Promise<Response> {
  assertExtractionConfig(c.cfg);
  if (c.cfg.modelProvider === "gemini" && c.cfg.geminiApiKey === "") {
    throw new ApiError("misconfigured");
  }
  const req = parseExtractRequest(parseJson(c.body));
  if (req === "too_long") throw new ApiError("payload_too_large");
  if (req === null) throw new ApiError("bad_request");

  const started = c.deps.now();
  const reservation = await reserve(c.env.DB, c.cfg, c.device.id, req.text.length, started);
  let result: Extraction;
  let usage: Usage;
  try {
    if (c.cfg.modelProvider === "fixture") {
      result = fixtureExtract(req.text);
      usage = { inputTokens: 0, outputTokens: 0 };
    } else {
      ({ result, usage } = await callGemini(c.cfg, c.deps, req.text, req.locale));
    }
  } catch (err) {
    await refund(c.env.DB, reservation);
    if (err instanceof ModelError) {
      log.event("extract.failed", { reason: err.reason, status: err.status });
      throw new ApiError(err.code, err.code === "model_unavailable" ? { retryAfter: 60 } : {});
    }
    throw err;
  }
  const actual =
    c.cfg.modelProvider === "fixture"
      ? 0
      : costNano(usage, c.cfg.priceInputNano, c.cfg.priceOutputNano);
  await settle(c.env.DB, reservation, actual);
  log.event("extract.ok", {
    provider: c.cfg.modelProvider,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    ms: c.deps.now() - started,
  });
  return json({ result, usage });
}
