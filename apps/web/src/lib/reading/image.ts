// Photos (SPEC §6.2): decode with EXIF orientation, scale to at most 2,000 px, store as JPEG.

import { ReadingError } from "./errors.ts";

export const MAX_IMAGE_SIDE = 2000;
export const JPEG_QUALITY = 0.85;

export interface DecodedImage {
  canvas: HTMLCanvasElement;
  jpeg: Blob;
  width: number;
  height: number;
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = JPEG_QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) reject(new ReadingError("cant_decode"));
        else resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

export function newCanvas(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new ReadingError("cant_decode");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export async function decodeImage(file: Blob): Promise<DecodedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ReadingError("cant_decode");
  }
  try {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const { canvas, ctx } = newCanvas(bitmap.width * scale, bitmap.height * scale);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await canvasToJpeg(canvas);
    return { canvas, jpeg, width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
  }
}
