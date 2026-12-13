// Amounts (SPEC §5.4): integer cents, the currency when the text shows one, and offsets.

export type AmountLocale = "en" | "de";

export interface AmountMatch {
  cents: number;
  currency: string | null;
  start: number;
  end: number;
}

const MARKERS: ReadonlyArray<[string, string]> = [
  ["€", "EUR"],
  ["EUR", "EUR"],
  ["£", "GBP"],
  ["GBP", "GBP"],
  ["$", "USD"],
  ["USD", "USD"],
  ["CHF", "CHF"],
  ["Fr.", "CHF"],
  ["SEK", "SEK"],
  ["NOK", "NOK"],
  ["DKK", "DKK"],
  ["PLN", "PLN"],
  ["CZK", "CZK"],
  ["CAD", "CAD"],
  ["AUD", "AUD"],
];

const GROUP_CHARS = /[ \u00a0\u202f'\u2019]/g;
// Digits with separators between them; a space only groups when exactly 3 digits follow.
const NUMBER = /\d+(?:(?:[.,'\u2019\u00a0\u202f]|[ ](?=\d{3}(?!\d)))\d+)*(?:[.,][-\u2013])?/g;

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[\p{L}\p{N}_]/u.test(ch);
}

function markerBefore(text: string, at: number): { code: string; start: number } | null {
  let i = at;
  if (text[i - 1] === " " || text[i - 1] === "\u00a0") i--;
  for (const [marker, code] of MARKERS) {
    const start = i - marker.length;
    if (start < 0 || text.slice(start, i) !== marker) continue;
    if (/^[A-Z]/.test(marker) && isWordChar(text[start - 1])) continue;
    return { code, start };
  }
  return null;
}

function markerAfter(text: string, at: number): { code: string; end: number } | null {
  let i = at;
  if (text[i] === " " || text[i] === "\u00a0") i++;
  for (const [marker, code] of MARKERS) {
    const end = i + marker.length;
    if (text.slice(i, end) !== marker) continue;
    if (/[A-Z]$/.test(marker) && isWordChar(text[end])) continue;
    return { code, end };
  }
  return null;
}

/** Parses the digits and separators of one number into cents, or null if unparsable. */
export function parseNumber(raw: string, locale: AmountLocale): number | null {
  let s = raw;
  let dashCents = false;
  const dash = /[.,][-\u2013]$/.exec(s);
  if (dash !== null) {
    s = s.slice(0, -2);
    dashCents = true;
  }
  s = s.replace(GROUP_CHARS, "");
  if (!/^\d+(?:[.,]\d+)*$/.test(s)) return null;
  let intPart = s;
  let frac = "";
  const hasDot = s.includes(".");
  const hasComma = s.includes(",");
  if (hasDot && hasComma) {
    const decimal = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",";
    const group = decimal === "." ? "," : ".";
    const at = s.lastIndexOf(decimal);
    intPart = s.slice(0, at);
    frac = s.slice(at + 1);
    if (intPart.includes(decimal)) return null;
    if (!/^\d{1,3}(?:[.,]\d{3})*$/.test(intPart) || intPart.includes(decimal)) return null;
    intPart = intPart.split(group).join("");
    if (!/^\d{1,2}$/.test(frac)) return null;
  } else if (hasDot || hasComma) {
    const sep = hasDot ? "." : ",";
    const parts = s.split(sep);
    const last = parts[parts.length - 1] ?? "";
    if (last.length === 2 && parts.length === 2) {
      intPart = parts[0] ?? "";
      frac = last;
    } else if (last.length === 3) {
      const groups = (sep === "," && locale === "en") || (sep === "." && locale === "de");
      if (!groups) return null;
      if (!/^\d{1,3}$/.test(parts[0] ?? "") || parts.slice(1).some((p) => p.length !== 3)) {
        return null;
      }
      intPart = parts.join("");
    } else {
      return null;
    }
  }
  if (dashCents && frac !== "") return null;
  const cents = Number(intPart) * 100 + Number(frac.padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Every amount in the text, with its currency when one is printed next to it. */
export function parseAmounts(text: string, locale: AmountLocale): AmountMatch[] {
  const out: AmountMatch[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const numStart = m.index;
    const numEnd = numStart + m[0].length;
    if (isWordChar(text[numStart - 1]) || isWordChar(text[numEnd])) continue;
    if (/[.,]/.test(text[numStart - 1] ?? "") && /\d/.test(text[numStart - 2] ?? "")) continue;
    if ((text[numEnd] === "." || text[numEnd] === ",") && /\d/.test(text[numEnd + 1] ?? "")) {
      continue;
    }
    const cents = parseNumber(m[0], locale);
    if (cents === null) continue;
    let start = numStart;
    let end = numEnd;
    let negative = false;
    if (text[start - 1] === "-") {
      negative = true;
      start--;
    }
    let currency: string | null = null;
    const before = markerBefore(text, start);
    if (before !== null) {
      currency = before.code;
      start = before.start;
      if (text[start - 1] === "-") {
        negative = true;
        start--;
      }
    } else {
      const after = markerAfter(text, end);
      if (after !== null) {
        currency = after.code;
        end = after.end;
      }
    }
    out.push({ cents: negative ? -cents : cents, currency, start, end });
  }
  return out;
}

/** Currency symbols and codes that show a currency anywhere in a document. */
export function currencyMentioned(text: string, currency: string): boolean {
  return MARKERS.some(([marker, code]) => {
    if (code !== currency) return false;
    if (!/^[A-Z]/.test(marker)) return text.includes(marker);
    return new RegExp(
      `(^|[^\\p{L}\\p{N}])${marker.replace(".", "\\.")}($|[^\\p{L}\\p{N}])`,
      "u",
    ).test(text);
  });
}

/** "84.20" → 8420, for model values. */
export function centsFromDecimal(value: string): number | null {
  const m = /^(-?)(\d{1,9})\.(\d{2})$/.exec(value.trim());
  if (m === null) return null;
  const cents = Number(m[2]) * 100 + Number(m[3]);
  return m[1] === "-" ? -cents : cents;
}

export function decimalFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}
