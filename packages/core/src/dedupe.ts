// Merging follow-up letters into the items they follow up, and the IBAN-change warning (§5.5).

import { compareDates, parseIsoDate } from "./civil-date.ts";
import { isTrusted, mergeKeyOf, type Item } from "./items.ts";
import { centsFromDecimal } from "./parse/amount.ts";
import { normalizeIban } from "./parse/iban.ts";
import type { DocumentType } from "./schema.ts";

/** Merges a new letter's item into an existing item with the same merge key. */
export function mergeItems(
  existing: Item,
  incoming: Item,
  documentType: DocumentType,
  now: number,
): Item {
  const out: Item = {
    ...existing,
    fields: { ...existing.fields },
    docIds: [...existing.docIds],
    history: [...existing.history],
    updatedAt: now,
  };
  for (const docId of incoming.docIds) {
    if (out.docIds.includes(docId)) continue;
    out.docIds.push(docId);
    out.history.push({ at: now, kind: "letter_added", docId });
  }

  const oldDue = existing.fields.dueDate;
  const newDue = incoming.fields.dueDate;
  if (newDue !== undefined) {
    const a = oldDue === undefined ? null : parseIsoDate(oldDue.value);
    const b = parseIsoDate(newDue.value);
    if (oldDue === undefined || a === null) {
      out.fields.dueDate = newDue;
    } else if (b !== null && compareDates(b, a) > 0) {
      out.fields.dueDate = newDue;
      out.history.push({ at: now, kind: "due_changed", from: oldDue.value, to: newDue.value });
    }
  }

  const oldAmount = existing.fields.amount;
  const newAmount = incoming.fields.amount;
  if (newAmount !== undefined) {
    if (oldAmount === undefined) {
      out.fields.amount = newAmount;
    } else if (
      centsFromDecimal(oldAmount.value) !== centsFromDecimal(newAmount.value) ||
      oldAmount.currency !== newAmount.currency
    ) {
      out.fields.amount = newAmount;
      out.history.push({
        at: now,
        kind: "amount_changed",
        from: `${oldAmount.value} ${oldAmount.currency ?? ""}`.trim(),
        to: `${newAmount.value} ${newAmount.currency ?? ""}`.trim(),
      });
    }
  }

  for (const key of ["payee", "iban", "reference"] as const) {
    const field = incoming.fields[key];
    if (out.fields[key] === undefined && field !== undefined) out.fields[key] = field;
  }

  if (existing.state === "done" && documentType === "payment_reminder") {
    out.state = "open";
    out.history.push({ at: now, kind: "reopened" });
  }
  out.mergeKey = existing.mergeKey ?? mergeKeyOf(out);
  return out;
}

/**
 * When an item's IBAN is trusted and differs from the IBAN on an earlier item from the same
 * sender, returns the earlier IBAN's last four characters.
 */
export function ibanWarningFor(
  item: Item,
  others: readonly Item[],
): { previousLast4: string } | null {
  const iban = item.fields.iban;
  if (iban === undefined || !isTrusted(iban) || item.senderKey === "") return null;
  const mine = normalizeIban(iban.value);
  const earlier = others
    .filter(
      (o) => o.id !== item.id && o.senderKey === item.senderKey && o.createdAt <= item.createdAt,
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  for (const other of earlier) {
    const theirs = other.fields.iban;
    if (theirs === undefined || !isTrusted(theirs)) continue;
    const value = normalizeIban(theirs.value);
    if (value !== mine) return { previousLast4: value.slice(-4) };
  }
  return null;
}

/** The result of adding new items to a list: merged into existing ones, or appended. */
export function addItems(
  existing: readonly Item[],
  incoming: readonly Item[],
  documentType: DocumentType,
  now: number,
): { items: Item[]; changed: Item[] } {
  const items = [...existing];
  const changed: Item[] = [];
  for (const item of incoming) {
    const match =
      item.mergeKey === null ? -1 : items.findIndex((e) => e.mergeKey === item.mergeKey);
    if (match >= 0) {
      const target = items[match];
      if (target === undefined) continue;
      const merged = mergeItems(target, item, documentType, now);
      items[match] = merged;
      changed.push(merged);
      continue;
    }
    const warning = ibanWarningFor(item, items);
    const added: Item =
      warning === null ? item : { ...item, ibanWarning: { ...warning, dismissed: false } };
    items.push(added);
    changed.push(added);
  }
  return { items, changed };
}
