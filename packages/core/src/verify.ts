// verifyField (SPEC §5.3): find the quote in the letter, re-read the value from the letter's own
// characters there, and check the value is sane. The first failure sets the reason.

import { addYears, compareDates, parseIsoDate, sameDate, type CivilDate } from "./civil-date.ts";
import { findQuote } from "./fuzzy.ts";
import { normalize } from "./normalize.ts";
import { centsFromDecimal, currencyMentioned, parseAmounts } from "./parse/amount.ts";
import { parseDates } from "./parse/date.ts";
import { findIbans, isValidIban, normalizeIban } from "./parse/iban.ts";
import { referenceMatches } from "./parse/reference.ts";

export type FieldKind = "sender" | "payee" | "amount" | "dueDate" | "iban" | "reference";

export type CheckReason =
  | "quote_not_found"
  | "value_mismatch"
  | "ambiguous_date"
  | "out_of_range"
  | "bad_checksum"
  | "unparsable";

export interface VerifyInput {
  kind: FieldKind;
  value: string;
  currency?: string;
  quote: string;
  text: string;
  locale: "en" | "de";
  today: CivilDate;
}

export interface VerifyResult {
  status: "verified" | "needs_check";
  reason?: CheckReason;
  /** The quote's [start, end) in the document text, for highlights. */
  span?: [number, number];
}

export const SANE_CURRENCIES = new Set([
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "CZK",
  "CAD",
  "AUD",
]);
const MIN_CENTS = 1;
const MAX_CENTS = 100_000_000;

/** Widens [start, end) out to the nearest whitespace on each side. */
export function widenToWords(text: string, start: number, end: number): [number, number] {
  let s = start;
  let e = end;
  while (s > 0 && !/\s/.test(text[s - 1] ?? "")) s--;
  while (e < text.length && !/\s/.test(text[e] ?? "")) e++;
  return [s, e];
}

function check(input: VerifyInput, matched: string): CheckReason | null {
  switch (input.kind) {
    case "amount": {
      const amounts = parseAmounts(matched, input.locale);
      if (amounts.length === 0) return "unparsable";
      const cents = centsFromDecimal(input.value);
      const same = amounts.filter((a) => a.cents === cents);
      if (cents === null || same.length === 0) return "value_mismatch";
      const currency = input.currency ?? "";
      const ok = same.some((a) =>
        a.currency !== null ? a.currency === currency : currencyMentioned(input.text, currency),
      );
      if (!ok) return "value_mismatch";
      if (cents < MIN_CENTS || cents > MAX_CENTS || !SANE_CURRENCIES.has(currency)) {
        return "out_of_range";
      }
      return null;
    }
    case "dueDate": {
      const dates = parseDates(matched);
      if (dates.length === 0) return "unparsable";
      const clear = dates.filter((d) => d.dates.length === 1);
      if (clear.length === 0) return "ambiguous_date";
      const value = parseIsoDate(input.value);
      if (value === null || !clear.some((d) => d.dates.some((r) => sameDate(r, value)))) {
        return "value_mismatch";
      }
      const low = addYears(input.today, -5);
      const high = addYears(input.today, 2);
      if (compareDates(value, low) < 0 || compareDates(value, high) > 0) return "out_of_range";
      return null;
    }
    case "iban": {
      const ibans = findIbans(matched);
      if (ibans.length === 0) return "unparsable";
      const value = normalizeIban(input.value);
      if (!ibans.some((m) => m.value === value)) return "value_mismatch";
      if (!isValidIban(value)) return "bad_checksum";
      return null;
    }
    case "reference":
      return referenceMatches(input.value, matched) ? null : "value_mismatch";
    case "sender":
    case "payee": {
      const value = normalize(input.value);
      return value !== "" && normalize(matched).includes(value) ? null : "value_mismatch";
    }
  }
}

export function verifyField(input: VerifyInput): VerifyResult {
  const found = findQuote(input.quote, input.text);
  if (found === null) return { status: "needs_check", reason: "quote_not_found" };
  const span: [number, number] = [found.start, found.end];
  const [from, to] = widenToWords(input.text, found.start, found.end);
  const reason = check(input, input.text.slice(from, to));
  return reason === null ? { status: "verified", span } : { status: "needs_check", reason, span };
}
