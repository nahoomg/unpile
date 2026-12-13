// The reading flow: files in, a stored document out, with progress and failure hooks for the UI.

import { getSettings } from "./db.ts";
import { ReadingError } from "./reading/errors.ts";
import { readFiles, type ReadProgress } from "./reading/pipeline.ts";
import { saveDocument } from "./store.ts";
import { fmt, S } from "./strings.ts";
import type { DocumentSource } from "./types.ts";

export interface Failure {
  id: string;
  files: File[];
  source: DocumentSource;
  message: string;
}

export interface FlowHooks {
  progress: (text: string | null, pct: number) => void;
  failed: (failure: Failure) => void;
  changed: () => void;
}

export function readingMessage(err: unknown): string {
  if (err instanceof ReadingError) {
    switch (err.code) {
      case "too_large":
        return S.tooLarge;
      case "too_many_pages":
        return S.tooManyPages;
      case "unsupported":
        return S.unsupported;
      case "cant_decode":
        return S.cantDecode;
      case "cant_open_pdf":
        return S.cantOpenPdf;
    }
  }
  return S.readFailed;
}

export function progressText(p: ReadProgress): string {
  return fmt(S.reading, { n: p.page, total: p.total, pct: p.pct });
}

/** Reads one letter (1–10 photos, or one PDF) and stores it. */
export async function addLetter(
  files: File[],
  source: DocumentSource,
  hooks: FlowHooks,
): Promise<string | null> {
  hooks.progress(progressText({ page: 1, total: Math.max(1, files.length), pct: 0 }), 0);
  try {
    const settings = await getSettings();
    const { doc, images } = await readFiles(files, {
      source,
      langs: source === "sample" ? "eng" : settings.ocrLangs,
      onProgress: (p) => {
        hooks.progress(progressText(p), p.pct);
      },
    });
    await saveDocument(doc, images);
    hooks.changed();
    return doc.id;
  } catch (err) {
    hooks.failed({ id: crypto.randomUUID(), files, source, message: readingMessage(err) });
    return null;
  } finally {
    hooks.progress(null, 0);
  }
}

/** The sample letter, read through the same pipeline. */
export async function sampleFile(): Promise<File> {
  const res = await fetch("/sample/brightwater-bill.png");
  if (!res.ok) throw new ReadingError("cant_decode");
  return new File([await res.blob()], "brightwater-bill.png", { type: "image/png" });
}
