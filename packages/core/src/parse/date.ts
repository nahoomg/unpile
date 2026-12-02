// Dates (SPEC §5.4): ISO, day-first dots, slashes with ambiguity, and month names in en and de.

import { civilDate, type CivilDate } from "../civil-date.ts";

export interface DateMatch {
  /** One reading, or two when the text is ambiguous (day-first reading first). */
  dates: CivilDate[];
  start: number;
  end: number;
}

const MONTHS: ReadonlyArray<[string, number]> = [
  ["january", 1],
  ["januar", 1],
  ["jänner", 1],
  ["jan", 1],
  ["february", 2],
  ["februar", 2],
  ["feb", 2],
  ["march", 3],
  ["märz", 3],
  ["maerz", 3],
  ["mär", 3],
  ["mar", 3],
  ["april", 4],
  ["apr", 4],
  ["may", 5],
  ["mai", 5],
  ["june", 6],
  ["juni", 6],
  ["jun", 6],
  ["july", 7],
  ["juli", 7],
  ["jul", 7],
  ["august", 8],
  ["aug", 8],
  ["september", 9],
  ["sept", 9],
  ["sep", 9],
  ["october", 10],
  ["oktober", 10],
  ["oct", 10],
  ["okt", 10],
  ["november", 11],
  ["nov", 11],
  ["december", 12],
  ["dezember", 12],
  ["dec", 12],
  ["dez", 12],
];

const MONTH_BY_NAME = new Map(MONTHS);
// Longest names first, so "sept" wins over "sep".
const MONTH_RE = [...MONTH_BY_NAME.keys()].sort((a, b) => b.length - a.length).join("|");
const ORDINAL = "(?:st|nd|rd|th)?";
const L = "(?<![\\p{L}\\p{N}])";
const R = "(?![\\p{L}\\p{N}])";

const PATTERNS: ReadonlyArray<{ re: RegExp; read: (m: RegExpExecArray) => CivilDate[] }> = [
  {
    re: new RegExp(`${L}(\\d{4})-(\\d{2})-(\\d{2})${R}`, "gu"),
    read: (m) => only(civilDate(num(m[1]), num(m[2]), num(m[3]))),
  },
  {
    re: new RegExp(`${L}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2})${R}`, "gu"),
    read: (m) => only(civilDate(year(m[3]), num(m[2]), num(m[1]))),
  },
  {
    re: new RegExp(`${L}(\\d{1,2})([/-])(\\d{1,2})\\2(\\d{4}|\\d{2})${R}`, "gu"),
    read: (m) => {
      const a = num(m[1]);
      const b = num(m[3]);
      const y = year(m[4]);
      if (a > 12) return only(civilDate(y, b, a));
      if (b > 12) return only(civilDate(y, a, b));
      const dayFirst = civilDate(y, b, a);
      const monthFirst = civilDate(y, a, b);
      if (dayFirst === null || monthFirst === null) return [];
      return a === b ? [dayFirst] : [dayFirst, monthFirst];
    },
  },
  {
    re: new RegExp(`${L}(\\d{1,2})${ORDINAL}\\.?\\s+(${MONTH_RE})\\.?,?\\s+(\\d{4})${R}`, "giu"),
    read: (m) => only(civilDate(num(m[3]), month(m[2]), num(m[1]))),
  },
  {
    re: new RegExp(`${L}(${MONTH_RE})\\.?\\s+(\\d{1,2})${ORDINAL},?\\s+(\\d{4})${R}`, "giu"),
    read: (m) => only(civilDate(num(m[3]), month(m[1]), num(m[2]))),
  },
];

function num(s: string | undefined): number {
  return Number(s ?? "NaN");
}

function year(s: string | undefined): number {
  const y = num(s);
  return (s ?? "").length === 2 ? 2000 + y : y;
}

function month(s: string | undefined): number {
  return MONTH_BY_NAME.get((s ?? "").toLowerCase()) ?? 0;
}

function only(date: CivilDate | null): CivilDate[] {
  return date === null ? [] : [date];
}

/** Every date in the text. Impossible dates aren't matches; overlaps keep the longest. */
export function parseDates(text: string): DateMatch[] {
  const found: DateMatch[] = [];
  for (const { re, read } of PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m !== null; m = re.exec(text)) {
      const dates = read(m);
      if (dates.length > 0) found.push({ dates, start: m.index, end: m.index + m[0].length });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const out: DateMatch[] = [];
  for (const match of found) {
    const last = out[out.length - 1];
    if (last !== undefined && match.start < last.end) continue;
    out.push(match);
  }
  return out;
}
