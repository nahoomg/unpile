// Basic mode (SPEC §5.6): on-device heuristics that return the extraction shape. Every field it
// finds is only a suggestion; each quote is the whole line around its match.

import { addYears, compareDates, formatIsoDate, type CivilDate } from "./civil-date.ts";
import { decimalFromCents, parseAmounts, type AmountLocale } from "./parse/amount.ts";
import { parseDates } from "./parse/date.ts";
import { findIbans } from "./parse/iban.ts";
import { referenceTokenAt } from "./parse/reference.ts";
import type { Extraction, ExtractionAction } from "./schema.ts";

const NEAR = 40;

const KEYWORDS = {
  en: {
    amount: ["amount due", "total due", "total", "balance due", "to pay", "please pay"],
    date: ["pay by", "due date", "due", "payable by", "before", "until", "by"],
    reference: [
      "reference",
      "ref",
      "invoice number",
      "invoice no",
      "customer number",
      "account number",
    ],
  },
  de: {
    amount: ["rechnungsbetrag", "gesamtbetrag", "zu zahlen", "betrag", "summe"],
    date: ["zahlbar bis", "fällig am", "fällig", "bis zum", "spätestens", "bis"],
    reference: [
      "verwendungszweck",
      "rechnungsnummer",
      "rechnung nr",
      "kundennummer",
      "aktenzeichen",
    ],
  },
} as const;

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** End offsets of every whole-word occurrence of a keyword, in text order. */
function keywordEnds(text: string, keyword: string): number[] {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(keyword)}(?![\\p{L}\\p{N}])`, "giu");
  return [...text.matchAll(re)].map((m) => m.index + m[0].length);
}

function countKeywords(text: string, lists: { readonly [k: string]: readonly string[] }): number {
  return Object.values(lists)
    .flat()
    .reduce((n, k) => n + keywordEnds(text, k).length, 0);
}

export function detectLocale(text: string): AmountLocale {
  return countKeywords(text, KEYWORDS.de) > countKeywords(text, KEYWORDS.en) ? "de" : "en";
}

function lineAround(text: string, at: number): string {
  const start = text.lastIndexOf("\n", at - 1) + 1;
  const nl = text.indexOf("\n", at);
  return text.slice(start, nl < 0 ? text.length : nl).trim();
}

/** The first match starting within 40 characters after a keyword, trying keywords in order. */
function afterKeyword<T extends { start: number }>(
  text: string,
  keywords: readonly string[],
  matches: readonly T[],
): T | null {
  for (const keyword of keywords) {
    for (const end of keywordEnds(text, keyword)) {
      const hit = matches.find((m) => m.start >= end && m.start - end <= NEAR);
      if (hit !== undefined) return hit;
    }
  }
  return null;
}

export function basicExtract(text: string, today: CivilDate): Extraction {
  const locale = detectLocale(text);
  const words = KEYWORDS[locale];
  const firstPage = text.split("\f")[0] ?? "";
  const sender = firstPage
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l !== "");

  const action: ExtractionAction = { kind: "other", title: sender ?? "" };

  const amounts = parseAmounts(text, locale).filter((a) => a.currency !== null && a.cents > 0);
  const amount =
    afterKeyword(text, words.amount, amounts) ??
    amounts.reduce<(typeof amounts)[number] | null>(
      (best, a) => (best === null || a.cents > best.cents ? a : best),
      null,
    );
  if (amount?.currency != null) {
    action.amount = {
      value: decimalFromCents(amount.cents),
      currency: amount.currency,
      quote: lineAround(text, amount.start),
    };
  }

  const dates = parseDates(text).filter((d) => d.dates.length === 1);
  const horizon = addYears(today, 2);
  const keyed = afterKeyword(text, words.date, dates);
  const fallback = dates
    .filter((d) => {
      const date = d.dates[0];
      return (
        date !== undefined && compareDates(date, today) > 0 && compareDates(date, horizon) <= 0
      );
    })
    .reduce<(typeof dates)[number] | null>((best, d) => {
      const a = d.dates[0];
      const b = best?.dates[0];
      return a !== undefined && (b === undefined || compareDates(a, b) > 0) ? d : best;
    }, null);
  const due = keyed ?? fallback;
  const dueDate = due?.dates[0];
  if (due !== null && dueDate !== undefined) {
    action.dueDate = { value: formatIsoDate(dueDate), quote: lineAround(text, due.start) };
  }

  const iban = findIbans(text).find((m) => m.valid);
  if (iban !== undefined) action.iban = { value: iban.value, quote: lineAround(text, iban.start) };

  for (const keyword of words.reference) {
    const found = keywordEnds(text, keyword)
      .map((end) => referenceTokenAt(text, end))
      .find((t) => t !== null);
    if (found != null) {
      action.reference = { value: found.token, quote: lineAround(text, found.start) };
      break;
    }
  }

  if (action.amount !== undefined || action.iban !== undefined) {
    action.kind = "pay";
    if (sender !== undefined) action.title = `Pay ${sender}`;
  }

  const result: Extraction = {
    language: locale,
    documentType: action.kind === "pay" ? "bill" : "other",
    summary: "",
    actions: action.title === "" && action.kind === "other" ? [] : [action],
  };
  if (sender !== undefined) result.sender = { value: sender, quote: sender };
  return result;
}
