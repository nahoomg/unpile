// findQuote (SPEC §5.3, step 1): exact for short quotes, otherwise the text substring with the
// smallest Levenshtein distance (approximate substring matching), the earliest winning a tie.

import { normalize, normalizeWithMap } from "./normalize.ts";

export interface QuoteMatch {
  /** [start, end) in the original text. */
  start: number;
  end: number;
  distance: number;
}

const EXACT_BELOW = 4;

export function maxDistance(quoteLength: number): number {
  return Math.max(1, Math.floor(quoteLength / 10));
}

export function findQuote(quote: string, text: string): QuoteMatch | null {
  const q = normalize(quote);
  if (q === "") return null;
  const t = normalizeWithMap(text);
  const toOriginal = (from: number, to: number, distance: number): QuoteMatch | null => {
    const start = t.starts[from];
    const end = t.ends[to - 1];
    return start === undefined || end === undefined ? null : { start, end, distance };
  };

  if (q.length < EXACT_BELOW) {
    const at = t.text.indexOf(q);
    return at < 0 ? null : toOriginal(at, at + q.length, 0);
  }

  // Sellers' algorithm: dist[i][j] is the best edit distance between q[0..i) and any text
  // substring ending at j; from[i][j] is where that substring starts. Two rows suffice.
  const n = q.length;
  const m = t.text.length;
  let dist = new Int32Array(m + 1);
  let from = new Int32Array(m + 1);
  for (let j = 0; j <= m; j++) from[j] = j;
  for (let i = 1; i <= n; i++) {
    const nextDist = new Int32Array(m + 1);
    const nextFrom = new Int32Array(m + 1);
    nextDist[0] = i;
    nextFrom[0] = 0;
    const qc = q.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const diag = (dist[j - 1] ?? 0) + (qc === t.text.charCodeAt(j - 1) ? 0 : 1);
      const skipText = (nextDist[j - 1] ?? 0) + 1;
      const skipQuote = (dist[j] ?? 0) + 1;
      if (diag <= skipText && diag <= skipQuote) {
        nextDist[j] = diag;
        nextFrom[j] = from[j - 1] ?? 0;
      } else if (skipQuote <= skipText) {
        nextDist[j] = skipQuote;
        nextFrom[j] = from[j] ?? 0;
      } else {
        nextDist[j] = skipText;
        nextFrom[j] = nextFrom[j - 1] ?? 0;
      }
    }
    dist = nextDist;
    from = nextFrom;
  }

  let best = -1;
  let bestDistance = Number.MAX_SAFE_INTEGER;
  for (let j = 1; j <= m; j++) {
    const d = dist[j] ?? Number.MAX_SAFE_INTEGER;
    if (d < bestDistance) {
      bestDistance = d;
      best = j;
    }
  }
  if (best < 0 || bestDistance > maxDistance(n)) return null;
  let start = from[best] ?? 0;
  let end = best;
  // Don't let the match start or end on the separating space.
  while (start < end && t.text[start] === " ") start++;
  while (end > start && t.text[end - 1] === " ") end--;
  if (start >= end) return null;
  return toOriginal(start, end, bestDistance);
}
