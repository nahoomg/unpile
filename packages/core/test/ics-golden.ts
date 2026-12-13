// The bill item used by the calendar golden file (SPEC §7.5).

import { buildItems, type Item } from "../src/items.ts";
import { parseExtraction } from "../src/validate.ts";
import { FIXTURES } from "./fixtures.ts";
import { fakeSpans } from "./spans.ts";

export const GOLDEN_NOW = Date.UTC(2026, 11, 20, 9, 0, 0);
export const GOLDEN_ITEM_ID = "6f1c2a9e-0d4b-4f57-9d55-3c1f0f8b9a21";

export function billItem(): Item {
  const { file, text } = FIXTURES[0];
  const parsed = parseExtraction(file.result);
  if (!parsed.ok) throw new Error(parsed.error);
  const [item] = buildItems({
    result: parsed.value,
    docId: "doc-bill",
    text,
    spans: fakeSpans(text),
    mode: "ai",
    locale: "en",
    today: { y: 2026, m: 12, d: 20 },
    now: GOLDEN_NOW,
    newId: () => GOLDEN_ITEM_ID,
  });
  if (item === undefined) throw new Error("no item");
  return item;
}
