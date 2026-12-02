// Items from an extraction (SPEC §5.5): one per action, each field checked against the letter
// (or marked suggested in basic mode), with highlight boxes from the document's spans (§6.5).

import { formatIsoDate, parseIsoDate, type CivilDate } from "./civil-date.ts";
import { findQuote } from "./fuzzy.ts";
import { centsFromDecimal } from "./parse/amount.ts";
import { alnum } from "./parse/reference.ts";
import type { ActionKind, DocumentType, Extraction, Quoted, QuotedAmount } from "./schema.ts";
import { verifyField, type CheckReason, type FieldKind } from "./verify.ts";

/** [x0, y0, x1, y1] in 0–1 page coordinates. */
export type Box = [number, number, number, number];

/** One OCR word or PDF text item, located in the document text. */
export interface Span {
  start: number;
  end: number;
  page: number;
  box: Box;
}

export interface Highlight {
  page: number;
  box: Box;
}

export type FieldStatus = "verified" | "needs_check" | "suggested" | "confirmed" | "edited";
export type ItemFieldKey = "payee" | "amount" | "dueDate" | "iban" | "reference";
export type ItemMode = "ai" | "basic" | "sample";
export type ItemState = "open" | "done" | "dismissed";

export interface ItemField {
  value: string;
  /** Amounts only. */
  currency?: string;
  quote: string;
  status: FieldStatus;
  reason?: CheckReason;
  docId: string;
  /** The quote's [start, end) in that document's text. */
  span?: [number, number];
  boxes: Highlight[];
}

export interface HistoryEntry {
  at: number;
  kind: "letter_added" | "due_changed" | "amount_changed" | "reopened";
  from?: string;
  to?: string;
  docId?: string;
}

export interface Item {
  id: string;
  kind: ActionKind;
  title: string;
  summary: string;
  fields: Partial<Record<ItemFieldKey, ItemField>>;
  state: ItemState;
  docIds: string[];
  history: HistoryEntry[];
  mergeKey: string | null;
  senderKey: string;
  ibanWarning: { previousLast4: string; dismissed: boolean } | null;
  mode: ItemMode;
  documentType: DocumentType;
  /** The action's position in its letter's result. */
  actionIndex: number;
  /** A letter that asks for nothing ("No action needed"). */
  noAction: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BuildInput {
  result: Extraction;
  docId: string;
  text: string;
  spans: readonly Span[];
  mode: ItemMode;
  locale: "en" | "de";
  today: CivilDate;
  now: number;
  newId: () => string;
}

const TRUSTED: ReadonlySet<FieldStatus> = new Set(["verified", "confirmed", "edited"]);

export function isTrusted(field: ItemField | undefined): boolean {
  return field !== undefined && TRUSTED.has(field.status);
}

/** Merges the boxes of every span overlapping [start, end), one box per line. */
export function highlightBoxes(
  span: [number, number] | undefined,
  spans: readonly Span[],
): Highlight[] {
  if (span === undefined) return [];
  const [start, end] = span;
  const hits = spans
    .filter((s) => s.start < end && s.end > start)
    .sort((a, b) => a.page - b.page || a.box[1] - b.box[1] || a.box[0] - b.box[0]);
  const out: Highlight[] = [];
  for (const hit of hits) {
    const last = out[out.length - 1];
    const height = hit.box[3] - hit.box[1];
    const sameLine =
      last !== undefined &&
      last.page === hit.page &&
      Math.abs((last.box[1] + last.box[3]) / 2 - (hit.box[1] + hit.box[3]) / 2) < height * 0.6;
    if (last !== undefined && sameLine) {
      last.box = [
        Math.min(last.box[0], hit.box[0]),
        Math.min(last.box[1], hit.box[1]),
        Math.max(last.box[2], hit.box[2]),
        Math.max(last.box[3], hit.box[3]),
      ];
    } else {
      out.push({ page: hit.page, box: [...hit.box] });
    }
  }
  return out;
}

function makeField(kind: FieldKind, quoted: Quoted | QuotedAmount, input: BuildInput): ItemField {
  const field: ItemField = {
    value: quoted.value,
    quote: quoted.quote,
    status: "suggested",
    docId: input.docId,
    boxes: [],
  };
  if ("currency" in quoted) field.currency = quoted.currency;
  if (input.mode === "basic") {
    const found = findQuote(quoted.quote, input.text);
    if (found !== null) field.span = [found.start, found.end];
  } else {
    const checked = verifyField({
      kind,
      value: quoted.value,
      ...("currency" in quoted ? { currency: quoted.currency } : {}),
      quote: quoted.quote,
      text: input.text,
      locale: input.locale,
      today: input.today,
    });
    field.status = checked.status;
    if (checked.reason !== undefined) field.reason = checked.reason;
    if (checked.span !== undefined) field.span = checked.span;
  }
  field.boxes = highlightBoxes(field.span, input.spans);
  return field;
}

export function buildItems(input: BuildInput): Item[] {
  const { result } = input;
  const base = {
    summary: result.summary,
    state: "open" as ItemState,
    docIds: [input.docId],
    history: [],
    ibanWarning: null,
    mode: input.mode,
    documentType: result.documentType,
    noAction: false,
    createdAt: input.now,
    updatedAt: input.now,
  };
  if (result.actions.length === 0) {
    const fields: Item["fields"] = {};
    if (result.sender !== undefined) fields.payee = makeField("sender", result.sender, input);
    const item: Item = {
      ...base,
      id: input.newId(),
      kind: "other",
      title: result.summary || result.sender?.value || "",
      fields,
      state: "done",
      mergeKey: null,
      senderKey: senderKey(result.sender?.value ?? ""),
      actionIndex: 0,
      noAction: true,
    };
    return [item];
  }
  return result.actions.map((action, actionIndex) => {
    const fields: Item["fields"] = {};
    const payee = action.payee ?? result.sender;
    if (payee !== undefined) fields.payee = makeField("payee", payee, input);
    if (action.amount !== undefined) fields.amount = makeField("amount", action.amount, input);
    if (action.dueDate !== undefined) fields.dueDate = makeField("dueDate", action.dueDate, input);
    if (action.iban !== undefined) fields.iban = makeField("iban", action.iban, input);
    if (action.reference !== undefined) {
      fields.reference = makeField("reference", action.reference, input);
    }
    const title =
      action.kind === "pay" && fields.payee !== undefined
        ? `Pay ${fields.payee.value}`
        : action.title;
    const item: Item = {
      ...base,
      id: input.newId(),
      kind: action.kind,
      title,
      fields,
      mergeKey: null,
      senderKey: senderKey(fields.payee?.value ?? ""),
      actionIndex,
    };
    item.mergeKey = mergeKeyOf(item);
    return item;
  });
}

const LEGAL_SUFFIXES = new Set([
  "ltd",
  "limited",
  "plc",
  "inc",
  "llc",
  "gmbh",
  "ag",
  "kg",
  "ug",
  "ev",
  "sa",
  "sarl",
  "bv",
  "nv",
  "dac",
  "co",
]);

/** NFKC, lower case, no punctuation or legal suffixes, then the first 3 words. */
export function senderKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, "")
    .split(/\s+/)
    .filter((w) => w !== "" && !LEGAL_SUFFIXES.has(w))
    .slice(0, 3)
    .join(" ");
}

export function mergeKeyOf(item: Pick<Item, "fields" | "senderKey">): string | null {
  const { reference, amount, dueDate } = item.fields;
  if (reference !== undefined && isTrusted(reference)) {
    return `ref:${item.senderKey}:${alnum(reference.value)}`;
  }
  if (amount?.status === "verified" && dueDate?.status === "verified") {
    const cents = centsFromDecimal(amount.value);
    const date = parseIsoDate(dueDate.value);
    if (cents !== null && date !== null) {
      return `amt:${item.senderKey}:${cents}:${formatIsoDate(date)}`;
    }
  }
  return null;
}
