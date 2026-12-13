// Document text and spans (SPEC §6.5): lines joined with "\n", pages with "\n\f\n", one span per
// word or PDF item, and the 12,000-character cut.

import type { PageText, Span } from "../types.ts";

export const MAX_TEXT_CHARS = 12_000;
export const PAGE_BREAK = "\n\f\n";

export interface AssembledText {
  text: string;
  spans: Span[];
  truncated: boolean;
}

export function assembleText(pages: readonly PageText[]): AssembledText {
  let text = "";
  const spans: Span[] = [];
  pages.forEach((page, pageIndex) => {
    if (pageIndex > 0) text += PAGE_BREAK;
    page.lines.forEach((line, lineIndex) => {
      if (lineIndex > 0) text += "\n";
      // Locate each word inside its line text, in order.
      let cursor = 0;
      for (const word of line.words) {
        if (word.text === "") continue;
        const at = line.text.indexOf(word.text, cursor);
        if (at < 0) continue;
        spans.push({
          start: text.length + at,
          end: text.length + at + word.text.length,
          page: pageIndex,
          box: word.box,
        });
        cursor = at + word.text.length;
      }
      text += line.text;
    });
  });
  if (text.length <= MAX_TEXT_CHARS) return { text, spans, truncated: false };
  return {
    text: text.slice(0, MAX_TEXT_CHARS),
    spans: spans
      .filter((s) => s.start < MAX_TEXT_CHARS)
      .map((s) => ({ ...s, end: Math.min(s.end, MAX_TEXT_CHARS) })),
    truncated: true,
  };
}

/** A text document (an email body): one page with no boxes. */
export function textPage(body: string): PageText {
  return {
    width: 0,
    height: 0,
    lines: body
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => ({ text: line, words: [] })),
  };
}
