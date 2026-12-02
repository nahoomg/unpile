import { describe, expect, it } from "vitest";
import { parseExtraction } from "../src/validate.ts";
import { FIXTURES } from "./fixtures.ts";

const base = {
  language: "en",
  documentType: "bill",
  summary: "Pay it.",
  actions: [{ kind: "pay", title: "Pay the bill" }],
};

describe("parseExtraction", () => {
  for (const { name, file } of FIXTURES) {
    it(`accepts the ${name} fixture result unchanged`, () => {
      const parsed = parseExtraction(file.result);
      expect(parsed).toEqual({ ok: true, value: file.result });
    });
  }

  it("fails when a required field is missing or invalid", () => {
    for (const key of ["language", "documentType", "summary", "actions"] as const) {
      const copy = Object.fromEntries(Object.entries(base).filter(([k]) => k !== key));
      expect(parseExtraction(copy).ok, key).toBe(false);
    }
    expect(parseExtraction({ ...base, language: "fr" }).ok).toBe(false);
    expect(parseExtraction({ ...base, documentType: "spam" }).ok).toBe(false);
    expect(parseExtraction({ ...base, actions: "none" }).ok).toBe(false);
    expect(parseExtraction(null).ok).toBe(false);
    expect(parseExtraction([]).ok).toBe(false);
  });

  it("trims strings and cuts the summary and titles", () => {
    const parsed = parseExtraction({
      ...base,
      summary: `  ${"s".repeat(200)}  `,
      actions: [{ kind: "pay", title: ` ${"t".repeat(100)} ` }],
    });
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.value.summary).toHaveLength(140);
    expect(parsed.value.actions[0]?.title).toHaveLength(80);
  });

  it("drops actions past the third and those with unknown kinds", () => {
    const parsed = parseExtraction({
      ...base,
      actions: [
        { kind: "pay", title: "1" },
        { kind: "dance", title: "x" },
        { kind: "reply", title: "2" },
        { kind: "attend", title: "3" },
        { kind: "other", title: "4" },
      ],
    });
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.value.actions.map((a) => a.title)).toEqual(["1", "2", "3"]);
  });

  it("drops bad fields but keeps the rest", () => {
    const parsed = parseExtraction({
      ...base,
      sender: { value: "", quote: "x" },
      actions: [
        {
          kind: "pay",
          title: "Pay",
          payee: { value: "Brightwater", quote: "q".repeat(301) },
          amount: { value: "84.20", currency: "eur", quote: "€84.20" },
          dueDate: { value: "2027-01-14", quote: "14 January 2027" },
          iban: { value: "I".repeat(201), quote: "x" },
          reference: { value: "4471-0093", quote: "  Reference: 4471-0093  " },
        },
      ],
    });
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.value.sender).toBeUndefined();
    expect(parsed.value.actions[0]).toEqual({
      kind: "pay",
      title: "Pay",
      dueDate: { value: "2027-01-14", quote: "14 January 2027" },
      reference: { value: "4471-0093", quote: "Reference: 4471-0093" },
    });
  });
});
