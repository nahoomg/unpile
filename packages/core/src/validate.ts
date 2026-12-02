// parseExtraction (SPEC §5.1): model output is untrusted, so every field is checked and trimmed.

import {
  ACTION_KINDS,
  DOCUMENT_TYPES,
  LANGUAGES,
  type ActionKind,
  type DocumentType,
  type Extraction,
  type ExtractionAction,
  type Language,
  type Quoted,
  type QuotedAmount,
} from "./schema.ts";

export type ParseResult = { ok: true; value: Extraction } | { ok: false; error: string };

const MAX_SUMMARY = 140;
const MAX_TITLE = 80;
const MAX_ACTIONS = 3;
const MAX_VALUE = 200;
const MAX_QUOTE = 300;

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : null;
}

function text(v: unknown): string | null {
  return typeof v === "string" ? v.trim() : null;
}

function oneOf<T extends string>(list: readonly T[], v: unknown): T | null {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;
}

function field(v: unknown): Quoted | null {
  const o = obj(v);
  const value = text(o?.value);
  const quote = text(o?.quote);
  if (value === null || quote === null || value === "" || quote === "") return null;
  if (value.length > MAX_VALUE || quote.length > MAX_QUOTE) return null;
  return { value, quote };
}

function amountField(v: unknown): QuotedAmount | null {
  const base = field(v);
  const currency = text(obj(v)?.currency);
  if (base === null || currency === null || !/^[A-Z]{3}$/.test(currency)) return null;
  return { ...base, currency };
}

function action(v: unknown): ExtractionAction | null {
  const o = obj(v);
  const kind = oneOf<ActionKind>(ACTION_KINDS, o?.kind);
  const title = text(o?.title);
  if (o === null || kind === null || title === null || title === "") return null;
  const out: ExtractionAction = { kind, title: title.slice(0, MAX_TITLE) };
  const payee = field(o.payee);
  if (payee !== null) out.payee = payee;
  const amount = amountField(o.amount);
  if (amount !== null) out.amount = amount;
  const dueDate = field(o.dueDate);
  if (dueDate !== null) out.dueDate = dueDate;
  const iban = field(o.iban);
  if (iban !== null) out.iban = iban;
  const reference = field(o.reference);
  if (reference !== null) out.reference = reference;
  return out;
}

export function parseExtraction(json: unknown): ParseResult {
  const o = obj(json);
  if (o === null) return { ok: false, error: "not_an_object" };
  const language = oneOf<Language>(LANGUAGES, o.language);
  if (language === null) return { ok: false, error: "language" };
  const documentType = oneOf<DocumentType>(DOCUMENT_TYPES, o.documentType);
  if (documentType === null) return { ok: false, error: "documentType" };
  const summary = text(o.summary);
  if (summary === null) return { ok: false, error: "summary" };
  if (!Array.isArray(o.actions)) return { ok: false, error: "actions" };
  const actions = o.actions
    .map(action)
    .filter((a): a is ExtractionAction => a !== null)
    .slice(0, MAX_ACTIONS);
  const value: Extraction = {
    language,
    documentType,
    summary: summary.slice(0, MAX_SUMMARY),
    actions,
  };
  const sender = field(o.sender);
  if (sender !== null) value.sender = sender;
  return { ok: true, value };
}
