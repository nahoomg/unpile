import { describe, expect, it } from "vitest";
import {
  buildGeminiRequest,
  geminiHeaders,
  geminiUrl,
  parseGeminiResponse,
} from "../src/gemini.ts";
import { SYSTEM_INSTRUCTION } from "../src/prompt.ts";
import { EXTRACTION_SCHEMA } from "../src/schema.ts";
import { FIXTURES } from "./fixtures.ts";

const result = FIXTURES[0].file.result;

function response(
  parts: Array<Record<string, unknown>>,
  finishReason = "STOP",
  usage: Record<string, number> = {
    promptTokenCount: 2100,
    candidatesTokenCount: 300,
    thoughtsTokenCount: 50,
  },
) {
  return { candidates: [{ content: { parts }, finishReason }], usageMetadata: usage };
}

describe("AC3.2 Gemini request", () => {
  it("AC3.2 matches SPEC §5.2 exactly", () => {
    expect(geminiUrl("gemini-3.5-flash-lite")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(geminiHeaders("KEY")).toEqual({
      "content-type": "application/json",
      "x-goog-api-key": "KEY",
    });
    expect(buildGeminiRequest("Amount due: €84.20", "en")).toEqual({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [
        {
          role: "user",
          parts: [{ text: "Locale hint: en\n<letter>\nAmount due: €84.20\n</letter>" }],
        },
      ],
      generationConfig: {
        maxOutputTokens: 1200,
        responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: EXTRACTION_SCHEMA } },
      },
    });
    expect(JSON.stringify(buildGeminiRequest("x", "de"))).not.toContain("temperature");
  });

  it("AC3.2 sends the schema from SPEC §5.1", () => {
    expect(EXTRACTION_SCHEMA.required).toEqual(["language", "documentType", "summary", "actions"]);
    expect(EXTRACTION_SCHEMA.properties.actions.maxItems).toBe(3);
    expect(EXTRACTION_SCHEMA.properties.actions.items.required).toEqual(["kind", "title"]);
    expect(EXTRACTION_SCHEMA.properties.actions.items.properties.amount.required).toEqual([
      "value",
      "currency",
      "quote",
    ]);
    expect(EXTRACTION_SCHEMA.properties.actions.items.properties.dueDate.properties.value).toEqual({
      type: "string",
      format: "date",
      description: "YYYY-MM-DD.",
    });
  });
});

describe("Gemini response", () => {
  it("joins non-thought parts and parses the result", () => {
    const json = JSON.stringify(result);
    const parsed = parseGeminiResponse(
      response([
        { text: "thinking about it", thought: true },
        { text: json.slice(0, 40) },
        { text: json.slice(40) },
      ]),
    );
    expect(parsed).toEqual({
      ok: true,
      result,
      usage: { inputTokens: 2100, outputTokens: 350 },
    });
  });

  it("requires finishReason STOP", () => {
    for (const reason of ["MAX_TOKENS", "SAFETY", "RECITATION", "OTHER"]) {
      const parsed = parseGeminiResponse(response([{ text: JSON.stringify(result) }], reason));
      expect(parsed).toMatchObject({ ok: false, reason: "finish_reason" });
    }
    expect(parseGeminiResponse({})).toMatchObject({ ok: false, reason: "finish_reason" });
  });

  it("rejects bad JSON and results that fail parseExtraction", () => {
    expect(parseGeminiResponse(response([{ text: "{not json" }]))).toMatchObject({
      ok: false,
      reason: "bad_json",
    });
    expect(parseGeminiResponse(response([{ text: '{"language":"en"}' }]))).toMatchObject({
      ok: false,
      reason: "bad_json",
    });
  });

  it("counts missing usage as 0", () => {
    const parsed = parseGeminiResponse(response([{ text: JSON.stringify(result) }], "STOP", {}));
    expect(parsed.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });
});
