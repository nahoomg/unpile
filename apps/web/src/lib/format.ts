// Formatting for the UI: amounts, due dates, relative hints, history and what Copy puts on the
// clipboard (AC4.8).

import {
  daysBetween,
  localDate,
  normalizeIban,
  parseIsoDate,
  type CivilDate,
  type HistoryEntry,
  type ItemField,
  type ItemFieldKey,
} from "@unpile/core";
import { fmt, S } from "./strings.ts";

export function uiLocale(): string {
  return typeof navigator === "undefined" ? "en-IE" : navigator.language || "en-IE";
}

function utc(date: CivilDate): Date {
  return new Date(Date.UTC(date.y, date.m - 1, date.d));
}

export function formatAmount(
  value: string,
  currency: string | undefined,
  locale = uiLocale(),
): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: currency ?? "EUR" }).format(
      n,
    );
  } catch {
    return `${value} ${currency ?? ""}`.trim();
  }
}

/** "Thu 14 Jan". Commas are dropped, so en-IE and en-GB read the same (SPEC §15.2). */
export function formatDueDate(date: CivilDate, locale = uiLocale()): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
    .format(utc(date))
    .replace(/,/g, "");
}

export function formatDue(date: CivilDate, locale = uiLocale()): string {
  return fmt(S.dueOn, { date: formatDueDate(date, locale) });
}

export function formatShortDate(date: CivilDate, locale = uiLocale()): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(utc(date));
}

export function formatLongDate(date: CivilDate, locale = uiLocale()): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(utc(date));
}

export function formatReceived(ms: number, locale = uiLocale()): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(ms);
}

/** "in 3 days", "tomorrow", "yesterday"… relative to the device's local date. */
export function relativeHint(date: CivilDate, now = new Date(), locale = uiLocale()): string {
  const days = daysBetween(localDate(now), date);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
}

export function dueDateOf(field: ItemField | undefined): CivilDate | null {
  return field === undefined ? null : parseIsoDate(field.value);
}

/** What Copy puts on the clipboard: the IBAN without spaces, the reference as printed, 84.20. */
export function copyValue(key: ItemFieldKey, field: ItemField): string {
  if (key === "iban") return normalizeIban(field.value);
  return field.value;
}

export function historyText(entry: HistoryEntry, locale = uiLocale()): string {
  switch (entry.kind) {
    case "due_changed": {
      const from = parseIsoDate(entry.from ?? "");
      const to = parseIsoDate(entry.to ?? "");
      return fmt(S.historyDueChanged, {
        from: from === null ? (entry.from ?? "") : formatShortDate(from, locale),
        to: to === null ? (entry.to ?? "") : formatShortDate(to, locale),
      });
    }
    case "amount_changed": {
      const [fromValue, fromCurrency] = (entry.from ?? "").split(" ");
      const [toValue, toCurrency] = (entry.to ?? "").split(" ");
      return fmt(S.historyAmountChanged, {
        from: formatAmount(fromValue ?? "", fromCurrency, locale),
        to: formatAmount(toValue ?? "", toCurrency, locale),
      });
    }
    case "letter_added":
      return S.historyLetterAdded;
    case "reopened":
      return S.historyReopened;
  }
}
