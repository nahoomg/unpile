// The extraction result (SPEC §5.1) and the JSON Schema sent to Gemini.

export const LANGUAGES = ["en", "de", "other"] as const;
export const DOCUMENT_TYPES = [
  "bill",
  "payment_reminder",
  "appointment",
  "deadline",
  "information",
  "advertising",
  "other",
] as const;
export const ACTION_KINDS = ["pay", "attend", "reply", "submit", "cancel", "other"] as const;

export type Language = (typeof LANGUAGES)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface Quoted {
  value: string;
  quote: string;
}

export interface QuotedAmount extends Quoted {
  currency: string;
}

export interface ExtractionAction {
  kind: ActionKind;
  title: string;
  payee?: Quoted;
  amount?: QuotedAmount;
  dueDate?: Quoted;
  iban?: Quoted;
  reference?: Quoted;
}

export interface Extraction {
  language: Language;
  documentType: DocumentType;
  sender?: Quoted;
  summary: string;
  actions: ExtractionAction[];
}

const QUOTE_DESCRIPTION = "Exact text copied from the letter that contains the value.";

function quoted(valueDescription: string, quoteDescription = QUOTE_DESCRIPTION) {
  return {
    type: "object",
    properties: {
      value: { type: "string", description: valueDescription },
      quote: { type: "string", description: quoteDescription },
    },
    required: ["value", "quote"],
  };
}

export const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    language: { type: "string", enum: [...LANGUAGES] },
    documentType: { type: "string", enum: [...DOCUMENT_TYPES] },
    sender: quoted("Name of the sender as printed."),
    summary: {
      type: "string",
      description:
        "One plain English sentence, at most 140 characters, saying what the letter wants.",
    },
    actions: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: [...ACTION_KINDS] },
          title: { type: "string", description: "Plain English, at most 80 characters." },
          payee: quoted("Who receives the payment, as printed."),
          amount: {
            type: "object",
            properties: {
              value: {
                type: "string",
                description: "Decimal number with a dot and two decimals, such as 84.20.",
              },
              currency: { type: "string", description: "ISO 4217 code, such as EUR." },
              quote: {
                type: "string",
                description: "Exact text copied from the letter that contains the amount.",
              },
            },
            required: ["value", "currency", "quote"],
          },
          dueDate: {
            type: "object",
            properties: {
              value: { type: "string", format: "date", description: "YYYY-MM-DD." },
              quote: {
                type: "string",
                description: "Exact text copied from the letter that contains the date.",
              },
            },
            required: ["value", "quote"],
          },
          iban: quoted(
            "IBAN without spaces, in capitals.",
            "Exact text copied from the letter that contains the IBAN.",
          ),
          reference: quoted(
            "Payment reference, invoice number or case number, as printed.",
            "Exact text copied from the letter that contains the reference.",
          ),
        },
        required: ["kind", "title"],
      },
    },
  },
  required: ["language", "documentType", "summary", "actions"],
} as const;
