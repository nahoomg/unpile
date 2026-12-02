// Sends the sample bill to the live Gemini API once (SPEC §5.2, §13.1). Only the human runs this,
// in a shell where GEMINI_API_KEY is exported. `--record` saves the result next to the fixture.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  buildGeminiRequest,
  costNano,
  geminiHeaders,
  geminiUrl,
  parseGeminiResponse,
} from "../packages/core/src/gemini.ts";
import { BRIGHTWATER_BILL } from "../packages/core/test/letters.ts";

const root = resolve(import.meta.dirname, "..");
const apiKey = process.env.GEMINI_API_KEY ?? "";
if (apiKey === "") {
  console.error("Set GEMINI_API_KEY in this shell first (never paste it into a chat).");
  process.exit(1);
}
const model = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const record = process.argv.includes("--record");

const txt = join(root, "fixtures/letters/brightwater-bill.txt");
const text = existsSync(txt) ? readFileSync(txt, "utf8") : BRIGHTWATER_BILL;

const res = await fetch(geminiUrl(model), {
  method: "POST",
  headers: geminiHeaders(apiKey),
  body: JSON.stringify(buildGeminiRequest(text, "en")),
  signal: AbortSignal.timeout(60_000),
});
const json: unknown = await res.json().catch(() => null);
if (!res.ok) {
  console.error(`HTTP ${res.status}`);
  console.error(JSON.stringify(json, null, 2));
  if (res.status === 400 && JSON.stringify(json).includes("responseFormat")) {
    console.error(
      "The API rejected responseFormat. Apply the SPEC §5.2 fallback (responseMimeType + responseJsonSchema) and record it in ADR 0004.",
    );
  }
  process.exit(1);
}

const parsed = parseGeminiResponse(json);
if (!parsed.ok) {
  console.error(`The response failed checks: ${parsed.reason}`);
  console.error(JSON.stringify(json, null, 2));
  process.exit(1);
}

console.log(JSON.stringify(parsed.result, null, 2));
const nano = costNano(parsed.usage, 300, 2500);
console.log(
  `model ${model}; input ${parsed.usage.inputTokens} tokens, output ${parsed.usage.outputTokens} tokens (thinking included); cost $${(nano / 1e9).toFixed(5)}`,
);
const action = parsed.result.actions[0];
console.log(
  `amount ${action?.amount?.value ?? "-"} ${action?.amount?.currency ?? ""}; due ${action?.dueDate?.value ?? "-"}; IBAN ${action?.iban?.value ?? "-"}`,
);

function flatten(value: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      for (const [p, s] of flatten(v, prefix === "" ? k : `${prefix}.${k}`)) out.set(p, s);
    }
  } else {
    out.set(prefix, JSON.stringify(value));
  }
  return out;
}

if (record) {
  const fixture = JSON.parse(
    readFileSync(join(root, "fixtures/model/brightwater-bill.json"), "utf8"),
  ) as { match: string[]; result: unknown };
  const dir = join(root, "fixtures/model/recorded");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "brightwater-bill.json"),
    `${JSON.stringify({ match: fixture.match, result: parsed.result }, null, 2)}\n`,
  );
  console.log("Wrote fixtures/model/recorded/brightwater-bill.json");

  const want = flatten(fixture.result);
  const got = flatten(parsed.result);
  const keys = [...new Set([...want.keys(), ...got.keys()])].sort();
  const diffs = keys.filter((k) => want.get(k) !== got.get(k));
  if (diffs.length === 0) console.log("The live result matches the fixture.");
  for (const k of diffs) {
    console.log(`${k}: fixture ${want.get(k) ?? "(none)"} → live ${got.get(k) ?? "(none)"}`);
  }
}
