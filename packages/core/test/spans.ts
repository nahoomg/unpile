import type { Span } from "../src/items.ts";

/** One span per word, one line per text line, like an OCR page. */
export function fakeSpans(text: string): Span[] {
  const spans: Span[] = [];
  let offset = 0;
  text.split("\n").forEach((line, lineIndex) => {
    for (const m of line.matchAll(/\S+/g)) {
      const x0 = m.index / 100;
      spans.push({
        start: offset + m.index,
        end: offset + m.index + m[0].length,
        page: 0,
        box: [x0, lineIndex / 50, x0 + m[0].length / 100, (lineIndex + 0.8) / 50],
      });
    }
    offset += line.length + 1;
  });
  return spans;
}
