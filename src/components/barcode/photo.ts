/** Reads a barcode from a chosen photo, the way in when no live camera is available. */
import { readScannedBarcode } from "@/domain/food/barcode";
import type { Detector } from "./detector";

/** Large camera photos decode much faster scaled down; the original is the second attempt. */
const PREVIEW_EDGE = 1600;

export class UnreadablePhotoError extends Error {}

function draw(bitmap: ImageBitmap, scale: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new UnreadablePhotoError();
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function readBarcodeFromPhoto(file: Blob, detector: Detector): Promise<string | null> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new UnreadablePhotoError();
  });
  try {
    const longEdge = Math.max(bitmap.width, bitmap.height);
    const scales = longEdge > PREVIEW_EDGE ? [PREVIEW_EDGE / longEdge, 1] : [1];
    for (const scale of scales) {
      for (const found of await detector.detect(draw(bitmap, scale))) {
        const code = readScannedBarcode(found.rawValue, found.format);
        if (code) return code;
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}
