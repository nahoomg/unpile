// The Gemini request and response (SPEC §5.2), shared by the Worker and the smoke script.

import { userText, SYSTEM_INSTRUCTION, type Locale } from "./prompt.ts";
import { EXTRACTION_SCHEMA, type Extraction } from "./schema.ts";
import { parseExtraction } from "./validate.ts";

export const MAX_OUTPUT_TOKENS = 1200;
export const GEMINI_TIMEOUT_MS = 25_000;

export function geminiUrl(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}

export function geminiHeaders(apiKey: string): Record<string, string> {
  return { "content-type": "application/json", "x-goog-api-key": apiKey };
}

export function buildGeminiRequest(text: string, locale: Locale): unknown {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: "user", parts: [{ text: userText(text, locale) }] }],
    generationConfig: {
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: EXTRACTION_SCHEMA } },
    },
  };
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export type GeminiParse =
  | { ok: true; result: Extraction; usage: Usage }
  | { ok: false; reason: "finish_reason" | "bad_json"; usage: Usage };

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : null;
}

function count(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export function geminiUsage(json: unknown): Usage {
  const meta = obj(obj(json)?.usageMetadata);
  return {
    inputTokens: count(meta?.promptTokenCount),
    outputTokens: count(meta?.candidatesTokenCount) + count(meta?.thoughtsTokenCount),
  };
}

export function parseGeminiResponse(json: unknown): GeminiParse {
  const usage = geminiUsage(json);
  const candidates = obj(json)?.candidates;
  const first = Array.isArray(candidates) ? obj(candidates[0]) : null;
  if (first?.finishReason !== "STOP") return { ok: false, reason: "finish_reason", usage };
  const parts = obj(first.content)?.parts;
  if (!Array.isArray(parts)) return { ok: false, reason: "bad_json", usage };
  const text = parts
    .map(obj)
    .filter((p): p is Obj => p !== null && p.thought !== true && typeof p.text === "string")
    .map((p) => p.text as string)
    .join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "bad_json", usage };
  }
  const result = parseExtraction(parsed);
  return result.ok
    ? { ok: true, result: result.value, usage }
    : { ok: false, reason: "bad_json", usage };
}

export function costNano(usage: Usage, priceInputNano: number, priceOutputNano: number): number {
  return usage.inputTokens * priceInputNano + usage.outputTokens * priceOutputNano;
}
