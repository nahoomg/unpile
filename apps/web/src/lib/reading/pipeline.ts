// Files in, a stored-ready document out (SPEC §6.1): limits, reading, progress and page images.

import type { OcrLangs } from "../db.ts";
import type { DocumentRecord, DocumentSource, PageImage, PageText } from "../types.ts";
import { ReadingError } from "./errors.ts";
import { assembleText } from "./text.ts";

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_PAGES = 10;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;

export type InputKind = "pdf" | "image";

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

export function classify(file: FileLike): InputKind {
  if (file.size > MAX_FILE_BYTES) throw new ReadingError("too_large");
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || (type === "" && /\.pdf$/i.test(file.name))) return "pdf";
  if (IMAGE_TYPES.has(type) || (type === "" && IMAGE_EXTENSIONS.test(file.name))) return "image";
  throw new ReadingError("unsupported");
}

/** Checks every limit before reading: one PDF, or 1–10 images. */
export function validateFiles(files: readonly FileLike[]): InputKind {
  if (files.length === 0) throw new ReadingError("unsupported");
  const kinds = files.map(classify);
  if (kinds.includes("pdf")) {
    if (files.length > 1) throw new ReadingError("unsupported");
    return "pdf";
  }
  if (files.length > MAX_PAGES) throw new ReadingError("too_many_pages");
  return "image";
}

export interface ReadProgress {
  page: number;
  total: number;
  pct: number;
}

export interface ReadOptions {
  source: DocumentSource;
  langs: OcrLangs;
  onProgress: (progress: ReadProgress) => void;
  id?: string;
  receivedAt?: number;
}

export interface ReadResult {
  doc: DocumentRecord;
  images: PageImage[];
}

function report(opts: ReadOptions, index: number, total: number, p: number): void {
  const overall = Math.min(1, (index + p) / total);
  opts.onProgress({
    page: Math.min(total, index + 1),
    total,
    pct: Math.round(overall * 100),
  });
}

export async function readFiles(files: readonly File[], opts: ReadOptions): Promise<ReadResult> {
  const kind = validateFiles(files);
  const id = opts.id ?? crypto.randomUUID();
  const pages: PageText[] = [];
  const images: PageImage[] = [];
  report(opts, 0, Math.max(1, files.length), 0);

  if (kind === "pdf") {
    const { readPdf } = await import("./pdf.ts");
    const file = files[0];
    if (file === undefined) throw new ReadingError("unsupported");
    const results = await readPdf(file, opts.langs, (page, total, p) => {
      report(opts, page, total, p);
    });
    results.forEach((r, page) => {
      pages.push(r.text);
      images.push({ docId: id, page, blob: r.jpeg, width: r.width, height: r.height });
    });
  } else {
    const { decodeImage } = await import("./image.ts");
    const { ocrCanvas } = await import("./ocr.ts");
    for (const [page, file] of files.entries()) {
      report(opts, page, files.length, 0);
      const decoded = await decodeImage(file);
      const text = await ocrCanvas(decoded.canvas, opts.langs, (p) => {
        report(opts, page, files.length, p);
      });
      pages.push(text);
      images.push({
        docId: id,
        page,
        blob: decoded.jpeg,
        width: decoded.width,
        height: decoded.height,
      });
      report(opts, page, files.length, 1);
    }
  }

  const { text, spans, truncated } = assembleText(pages);
  const first = files[0];
  return {
    doc: {
      id,
      source: opts.source,
      receivedAt: opts.receivedAt ?? Date.now(),
      name: first?.name ?? "",
      pages,
      text,
      truncated,
      spans,
      hasImages: true,
      mode: null,
      email: null,
      result: null,
    },
    images,
  };
}
