// Calendar files (SPEC §7.5): one all-day event on the due date, with an alarm at 09:00 local
// time N days before. CRLF line endings, folding at 75 octets, escaped text.

import { addDays, parseIsoDate, type CivilDate } from "./civil-date.ts";
import type { Item } from "./items.ts";
import { normalizeIban } from "./parse/iban.ts";

const SYMBOLS: Readonly<Record<string, string>> = { EUR: "€", GBP: "£", USD: "$" };

/** "€84.20", or "CHF 84.20" for currencies without a short symbol. */
export function plainAmount(value: string, currency: string | undefined): string {
  const code = currency ?? "";
  const symbol = SYMBOLS[code];
  return symbol === undefined ? `${code} ${value}`.trim() : `${symbol}${value}`;
}

export function escapeText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, String.raw`\;`)
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets with CRLF + space, never inside a UTF-8 sequence. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (octets + size > limit) {
      parts.push(current);
      current = "";
      octets = 0;
      limit = 74; // continuation lines start with a space
    }
    current += ch;
    octets += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function dateValue(date: CivilDate): string {
  return `${String(date.y).padStart(4, "0")}${String(date.m).padStart(2, "0")}${String(date.d).padStart(2, "0")}`;
}

function stamp(now: number): string {
  return new Date(now)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** 09:00 on the day N days before the all-day event, as a trigger relative to its start. */
export function alarmTrigger(daysBefore: number): string {
  if (daysBefore <= 0) return "PT9H";
  if (daysBefore === 1) return "-PT15H";
  return `-P${daysBefore - 1}DT15H`;
}

export function icsFileName(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `unpile-${slug || "item"}.ics`;
}

/** Returns null when the item has no usable due date. */
export function buildIcs(item: Item, daysBefore: number, now: number): string | null {
  const due = item.fields.dueDate === undefined ? null : parseIsoDate(item.fields.dueDate.value);
  if (due === null) return null;
  const amount = item.fields.amount;
  const summary =
    amount === undefined
      ? item.title
      : `${item.title} · ${plainAmount(amount.value, amount.currency)}`;
  const description: string[] = [];
  if (item.fields.reference !== undefined) {
    description.push(`Reference: ${item.fields.reference.value}`);
  }
  if (item.fields.iban !== undefined) {
    description.push(`IBAN: ${normalizeIban(item.fields.iban.value)}`);
  }
  description.push("Added by Unpile");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Unpile//Unpile 1.0//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${item.id}@unpile`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART;VALUE=DATE:${dateValue(due)}`,
    `DTEND;VALUE=DATE:${dateValue(addDays(due, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description.join("\n"))}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(item.title)}`,
    `TRIGGER:${alarmTrigger(daysBefore)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
