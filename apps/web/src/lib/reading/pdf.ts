// PDFs (SPEC §6.3): pdf.js text where a page has a text layer, OCR where it doesn't, and a
// 1,240 px render of every page for highlights.

import type { PDFPageProxy } from "pdfjs-dist";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import type { OcrLangs } from "../db.ts";
import type { Box, PageLine, PageText } from "../types.ts";
import { ReadingError } from "./errors.ts";
import { canvasToJpeg, newCanvas } from "./image.ts";
import { ocrCanvas } from "./ocr.ts";

export const MAX_PAGES = 10;
const OCR_WIDTH = 2000;
const IMAGE_WIDTH = 1240;
const MIN_TEXT_CHARS = 30;

export interface PdfPageResult {
  text: PageText;
  jpeg: Blob;
  width: number;
  height: number;
}

async function renderPage(page: PDFPageProxy, width: number): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const { canvas } = newCanvas(viewport.width, viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

function isTextItem(item: unknown): item is TextItem {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}

/** Groups pdf.js text items into lines, with item boxes in 0–1 page coordinates. */
export async function pdfTextLines(
  page: PDFPageProxy,
): Promise<{ lines: PageLine[]; chars: number }> {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const lines: PageLine[] = [];
  let current: PageLine = { text: "", words: [] };
  let lastRight = 0;
  let lastY: number | null = null;
  let chars = 0;
  const close = (): void => {
    current.text = current.text.trim();
    if (current.text !== "") lines.push(current);
    current = { text: "", words: [] };
    lastY = null;
  };
  for (const item of content.items) {
    if (!isTextItem(item)) continue;
    const [, , , , e = 0, f = 0] = item.transform as number[];
    // pdf.js 6 dropped convertToViewportRectangle; convert both corners instead.
    const [x0 = 0, y0 = 0] = viewport.convertToViewportPoint(e, f) as number[];
    const [x1 = 0, y1 = 0] = viewport.convertToViewportPoint(
      e + item.width,
      f + item.height,
    ) as number[];
    const box: Box = [
      Math.min(x0, x1) / viewport.width,
      Math.min(y0, y1) / viewport.height,
      Math.max(x0, x1) / viewport.width,
      Math.max(y0, y1) / viewport.height,
    ];
    const height = Math.abs(y1 - y0) || 10;
    if (lastY !== null && Math.abs(Math.min(y0, y1) - lastY) > height * 0.6) close();
    const str = item.str;
    if (str.trim() !== "") {
      chars += str.replace(/\s/g, "").length;
      const left = Math.min(x0, x1);
      const needsSpace =
        current.text !== "" &&
        !/\s$/.test(current.text) &&
        !/^\s/.test(str) &&
        left - lastRight > height * 0.15;
      if (needsSpace) current.text += " ";
      current.words.push({ text: str.trim(), box });
      current.text += str;
      lastRight = Math.max(x0, x1);
      lastY = Math.min(y0, y1);
    }
    if (item.hasEOL) close();
  }
  close();
  return { lines, chars };
}

export async function readPdf(
  file: Blob,
  langs: OcrLangs,
  progress: (page: number, total: number, p: number) => void,
): Promise<PdfPageResult[]> {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    enableXfa: false,
    useSystemFonts: false,
  });
  let doc;
  try {
    doc = await task.promise;
  } catch {
    await task.destroy();
    throw new ReadingError("cant_open_pdf");
  }
  try {
    if (doc.numPages > MAX_PAGES) throw new ReadingError("too_many_pages");
    const results: PdfPageResult[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      progress(i, doc.numPages, 0);
      const page = await doc.getPage(i + 1);
      const { lines, chars } = await pdfTextLines(page);
      const image = await renderPage(page, IMAGE_WIDTH);
      let text: PageText;
      if (chars >= MIN_TEXT_CHARS) {
        text = { width: image.width, height: image.height, lines };
      } else {
        const big = await renderPage(page, OCR_WIDTH);
        text = await ocrCanvas(big, langs, (p) => {
          progress(i, doc.numPages, p);
        });
      }
      results.push({
        text,
        jpeg: await canvasToJpeg(image),
        width: image.width,
        height: image.height,
      });
      progress(i, doc.numPages, 1);
      page.cleanup();
    }
    return results;
  } finally {
    await task.destroy();
  }
}
