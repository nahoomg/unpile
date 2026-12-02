import { describe, expect, it } from "vitest";
import { buildItems, highlightBoxes, senderKey, type Span } from "../src/items.ts";
import { fakeSpans } from "./spans.ts";
import { parseExtraction } from "../src/validate.ts";
import { FIXTURES } from "./fixtures.ts";

const TODAY = { y: 2026, m: 12, d: 20 };

let next = 0;
const newId = () => `item-${++next}`;

describe("buildItems", () => {
  for (const { name, file, text } of FIXTURES) {
    it(`checks every ${name} field against its own letter as verified`, () => {
      const parsed = parseExtraction(file.result);
      if (!parsed.ok) throw new Error(parsed.error);
      const items = buildItems({
        result: parsed.value,
        docId: name,
        text,
        spans: fakeSpans(text),
        mode: "ai",
        locale: parsed.value.language === "de" ? "de" : "en",
        today: TODAY,
        now: 1,
        newId,
      });
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        const fields = Object.entries(item.fields);
        expect(fields.length).toBeGreaterThan(0);
        for (const [key, field] of fields) {
          expect(field.status, `${name} ${key}: ${field.reason ?? ""}`).toBe("verified");
          expect(field.boxes.length, `${name} ${key} boxes`).toBeGreaterThan(0);
        }
      }
    });
  }

  it("builds the bill item with title, keys and one box per quoted line", () => {
    const { file, text } = FIXTURES[0];
    const parsed = parseExtraction(file.result);
    if (!parsed.ok) throw new Error(parsed.error);
    const [item] = buildItems({
      result: parsed.value,
      docId: "doc-1",
      text,
      spans: fakeSpans(text),
      mode: "ai",
      locale: "en",
      today: TODAY,
      now: 1,
      newId,
    });
    expect(item?.title).toBe("Pay Brightwater Utilities Ltd");
    expect(item?.senderKey).toBe("brightwater utilities");
    expect(item?.mergeKey).toBe("ref:brightwater utilities:44710093");
    const iban = item?.fields.iban;
    expect(iban?.boxes).toHaveLength(1);
    const line = text.split("\n").indexOf("IBAN: IE29 AIBK 9311 5212 3456 78");
    expect(iban?.boxes[0]?.box[1]).toBeCloseTo(line / 50);
    expect(iban?.boxes[0]?.box[0]).toBe(0);
  });

  it("marks basic-mode fields as suggested, with highlight spans", () => {
    const { text } = FIXTURES[0];
    const [item] = buildItems({
      result: {
        language: "en",
        documentType: "bill",
        summary: "",
        actions: [
          {
            kind: "pay",
            title: "Pay Brightwater Utilities Ltd",
            amount: { value: "84.20", currency: "EUR", quote: "Amount due: €84.20" },
          },
        ],
      },
      docId: "doc-2",
      text,
      spans: fakeSpans(text),
      mode: "basic",
      locale: "en",
      today: TODAY,
      now: 1,
      newId,
    });
    expect(item?.fields.amount?.status).toBe("suggested");
    expect(item?.fields.amount?.boxes).toHaveLength(1);
    expect(item?.mergeKey).toBeNull();
  });

  it("files a letter that asks for nothing under Done", () => {
    const [item] = buildItems({
      result: {
        language: "en",
        documentType: "information",
        summary: "Your tariff is unchanged.",
        actions: [],
      },
      docId: "doc-3",
      text: "Acme Energy\nYour tariff is unchanged.",
      spans: [],
      mode: "ai",
      locale: "en",
      today: TODAY,
      now: 1,
      newId,
    });
    expect(item).toMatchObject({
      kind: "other",
      state: "done",
      noAction: true,
      title: "Your tariff is unchanged.",
    });
  });

  it("merges boxes per line and skips spans outside the quote", () => {
    const spans: Span[] = [
      { start: 0, end: 4, page: 0, box: [0.1, 0.1, 0.2, 0.12] },
      { start: 5, end: 9, page: 0, box: [0.21, 0.1, 0.3, 0.12] },
      { start: 10, end: 14, page: 0, box: [0.1, 0.2, 0.2, 0.22] },
      { start: 20, end: 24, page: 1, box: [0.1, 0.1, 0.2, 0.12] },
    ];
    expect(highlightBoxes([2, 12], spans)).toEqual([
      { page: 0, box: [0.1, 0.1, 0.3, 0.12] },
      { page: 0, box: [0.1, 0.2, 0.2, 0.22] },
    ]);
  });

  it("computes sender keys without punctuation or legal suffixes", () => {
    expect(senderKey("Brightwater Utilities Ltd")).toBe("brightwater utilities");
    expect(senderKey("Lakeside Internet GmbH")).toBe("lakeside internet");
    expect(senderKey("ACME Holdings Group North Plc")).toBe("acme holdings group");
    expect(senderKey("Sportverein Nord e.V.")).toBe("sportverein nord");
    expect(senderKey("Ｂｒｉｇｈｔｗａｔｅｒ, Utilities LIMITED")).toBe("brightwater utilities");
  });
});
