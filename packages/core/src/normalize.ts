// Text normalization for quote matching (SPEC §5.3): Unicode NFKC, lower case, whitespace runs to
// one space, soft hyphens removed, with a map from normalized offsets back to original ones.

export interface Normalized {
  text: string;
  /** starts[i] is the original offset of the character that produced normalized char i. */
  starts: number[];
  /** ends[i] is the original offset just after that character. */
  ends: number[];
}

const SOFT_HYPHEN = "­";

export function normalizeWithMap(input: string): Normalized {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let i = 0;
  for (const ch of input) {
    const start = i;
    i += ch.length;
    if (ch === SOFT_HYPHEN) continue;
    if (/\s/u.test(ch)) {
      if (text.endsWith(" ")) {
        ends[ends.length - 1] = i;
        continue;
      }
      text += " ";
      starts.push(start);
      ends.push(i);
      continue;
    }
    for (const out of ch.normalize("NFKC").toLowerCase()) {
      if (/\s/u.test(out)) {
        if (text.endsWith(" ")) continue;
        text += " ";
      } else {
        text += out;
      }
      for (let k = 0; k < out.length; k++) {
        starts.push(start);
        ends.push(i);
      }
    }
  }
  return { text, starts, ends };
}

export function normalize(input: string): string {
  return normalizeWithMap(input).text.trim();
}
