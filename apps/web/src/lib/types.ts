// Records the app stores on the device (SPEC §6.5, §8.3).

import type { Box, Extraction, Item, Span } from "@unpile/core";

export type { Box, Item, Span };

export interface PageWord {
  text: string;
  box: Box;
}

export interface PageLine {
  text: string;
  words: PageWord[];
}

export interface PageText {
  width: number;
  height: number;
  lines: PageLine[];
}

export type DocumentSource = "camera" | "file" | "email" | "sample";
export type ReadingMode = "ai" | "basic" | "sample";

export interface EmailMeta {
  from: string;
  subject: string;
  date: string;
}

export interface DocumentRecord {
  id: string;
  source: DocumentSource;
  receivedAt: number;
  /** The file's name, for the letters list. */
  name: string;
  pages: PageText[];
  /** Pages joined with "\n\f\n", cut at 12,000 characters. */
  text: string;
  truncated: boolean;
  spans: Span[];
  /** Whether the pages have stored images (an email body has none). */
  hasImages: boolean;
  mode: ReadingMode | null;
  email: EmailMeta | null;
  /** The extraction result, once the letter has been read for actions. */
  result: Extraction | null;
}

export interface PageImage {
  docId: string;
  page: number;
  blob: Blob;
  width: number;
  height: number;
}

export interface OutboxEntry {
  docId: string;
  attempts: number;
  nextTryAt: number;
}
