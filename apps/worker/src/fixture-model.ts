// The fixture model (SPEC §15.1): returns a saved result whose match strings all appear in the
// normalized text. Used in development and tests; production refuses it (SPEC §9.5).

import { parseExtraction, type Extraction } from "@unpile/core";
import bill from "../../../fixtures/model/brightwater-bill.json";
import newBank from "../../../fixtures/model/brightwater-new-bank.json";
import reminder from "../../../fixtures/model/brightwater-reminder.json";
import harbor from "../../../fixtures/model/harbor-dental.json";
import lakeside from "../../../fixtures/model/lakeside-invoice.json";

interface FixtureFile {
  match: string[];
  result: unknown;
}

// In file-name order; the first file whose match strings all appear wins.
const FIXTURES: ReadonlyArray<[string, FixtureFile]> = [
  ["brightwater-bill", bill],
  ["brightwater-new-bank", newBank],
  ["brightwater-reminder", reminder],
  ["harbor-dental", harbor],
  ["lakeside-invoice", lakeside],
];

const NO_MATCH: Extraction = {
  language: "other",
  documentType: "other",
  summary: "No fixture matched this text.",
  actions: [],
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ");
}

export function fixtureExtract(text: string): Extraction {
  const normalized = normalize(text);
  for (const [, file] of FIXTURES) {
    if (!file.match.every((m) => normalized.includes(normalize(m)))) continue;
    const parsed = parseExtraction(file.result);
    if (parsed.ok) return parsed.value;
  }
  return NO_MATCH;
}
