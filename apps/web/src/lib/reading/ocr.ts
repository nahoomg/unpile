// On-device OCR with self-hosted tesseract.js (SPEC §6.4). One worker, created on first use.

import type Tesseract from "tesseract.js";
import type { OcrLangs } from "../db.ts";
import type { PageLine, PageText } from "../types.ts";

let worker: Promise<Tesseract.Worker> | null = null;
let workerLangs: OcrLangs | null = null;
let onProgress: ((p: number) => void) | null = null;

async function getWorker(langs: OcrLangs): Promise<Tesseract.Worker> {
  if (worker !== null && workerLangs !== langs) {
    const old = await worker;
    await old.reinitialize(langs);
    workerLangs = langs;
    return old;
  }
  if (worker === null) {
    workerLangs = langs;
    worker = import("tesseract.js").then(({ createWorker }) =>
      createWorker(langs, 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/core",
        langPath: "/ocr/lang",
        workerBlobURL: false,
        cacheMethod: "none",
        logger: (m) => {
          if (m.status === "recognizing text") onProgress?.(m.progress);
        },
      }),
    );
    worker.catch(() => {
      worker = null;
      workerLangs = null;
    });
  }
  return worker;
}

/** Recognizes a canvas, returning lines and word boxes in 0–1 coordinates. */
export async function ocrCanvas(
  canvas: HTMLCanvasElement,
  langs: OcrLangs,
  progress: (p: number) => void,
): Promise<PageText> {
  const w = await getWorker(langs);
  onProgress = progress;
  try {
    const { data } = await w.recognize(canvas, {}, { blocks: true });
    progress(1);
    const lines: PageLine[] = [];
    const sx = 1 / canvas.width;
    const sy = 1 / canvas.height;
    for (const block of data.blocks ?? []) {
      for (const paragraph of block.paragraphs) {
        for (const line of paragraph.lines) {
          const words = line.words
            .map((word) => ({
              text: word.text.trim(),
              box: [word.bbox.x0 * sx, word.bbox.y0 * sy, word.bbox.x1 * sx, word.bbox.y1 * sy] as [
                number,
                number,
                number,
                number,
              ],
            }))
            .filter((word) => word.text !== "");
          if (words.length > 0) lines.push({ text: words.map((wd) => wd.text).join(" "), words });
        }
      }
    }
    return { width: canvas.width, height: canvas.height, lines };
  } finally {
    onProgress = null;
  }
}
