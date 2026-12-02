import { describe, expect, it } from "vitest";
import type { PageText } from "../types.ts";
import { assembleText, MAX_TEXT_CHARS, textPage } from "./text.ts";

const page = (lines: string[][]): PageText => ({
  width: 1000,
  height: 1400,
  lines: lines.map((words, y) => ({
    text: words.join(" "),
    words: words.map((w, x) => ({ text: w, box: [x / 10, y / 10, (x + 1) / 10, (y + 1) / 10] })),
  })),
});

describe("text assembly", () => {
  it("joins lines with \\n and pages with \\n\\f\\n", () => {
    const { text, truncated } = assembleText([
      page([
        ["Brightwater", "Utilities"],
        ["Amount", "due:", "€84.20"],
      ]),
      page([["Page", "two"]]),
    ]);
    expect(text).toBe("Brightwater Utilities\nAmount due: €84.20\n\f\nPage two");
    expect(truncated).toBe(false);
  });

  it("records one span per word at its offset", () => {
    const { text, spans } = assembleText([page([["IBAN:", "IE29", "AIBK"]]), page([["Ref", "1"]])]);
    expect(spans).toHaveLength(5);
    for (const span of spans) expect(text.slice(span.start, span.end)).not.toContain(" ");
    expect(text.slice(spans[1]?.start, spans[1]?.end)).toBe("IE29");
    expect(spans[1]?.box).toEqual([0.1, 0, 0.2, 0.1]);
    expect(spans[3]).toMatchObject({ page: 1, start: text.indexOf("Ref") });
  });

  it("handles repeated words in order", () => {
    const { text, spans } = assembleText([page([["4471-0093", "and", "4471-0093"]])]);
    expect(spans.map((s) => s.start)).toEqual([0, 10, 14]);
    expect(text.slice(spans[2]?.start, spans[2]?.end)).toBe("4471-0093");
  });

  it("cuts at 12,000 characters and flags it", () => {
    const words = Array.from({ length: 3000 }, (_, i) => `w${i}`);
    const { text, spans, truncated } = assembleText([page([words])]);
    expect(text).toHaveLength(MAX_TEXT_CHARS);
    expect(truncated).toBe(true);
    expect(spans.every((s) => s.end <= MAX_TEXT_CHARS)).toBe(true);
  });

  it("makes a text page for email bodies", () => {
    const p = textPage("From: a\r\nSubject: b\r\n\r\nHello");
    expect(p.lines.map((l) => l.text)).toEqual(["From: a", "Subject: b", "", "Hello"]);
    expect(assembleText([p]).text).toBe("From: a\nSubject: b\n\nHello");
  });
});
