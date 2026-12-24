/** Picks a barcode decoder: the browser's own one if it can read EAN, otherwise ZXing (WASM). */

export const BARCODE_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;
type ProductFormat = (typeof BARCODE_FORMATS)[number];

export interface DetectedCode {
  rawValue: string;
  format?: string;
}

export interface Detector {
  detect(source: ImageBitmapSource): Promise<DetectedCode[]>;
}

export interface LoadedDetector extends Detector {
  native: boolean;
}

interface NativeBarcodeDetector {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: NativeBarcodeDetector;
  }
}

/**
 * The mere presence of `BarcodeDetector` says little: some Chromium builds ship the interface
 * without any format behind it.
 */
async function createNativeDetector(): Promise<Detector | null> {
  const Native = typeof window === "undefined" ? undefined : window.BarcodeDetector;
  if (!Native?.getSupportedFormats) return null;
  try {
    const supported = await Native.getSupportedFormats();
    if (!supported.includes("ean_13") || !supported.includes("ean_8")) return null;
    const formats: ProductFormat[] = BARCODE_FORMATS.filter((f) => supported.includes(f));
    return new Native({ formats });
  } catch {
    return null;
  }
}

let fallback: Promise<LoadedDetector> | null = null;

/** Downloads the decoder chunk and its WASM on first use only; a failed load can be retried. */
function loadFallback(): Promise<LoadedDetector> {
  fallback ??= import("./zxing-detector")
    .then(async (mod) => {
      const detector = await mod.createZXingDetector(BARCODE_FORMATS);
      return { native: false, detect: (source: ImageBitmapSource) => detector.detect(source) };
    })
    .catch((error: unknown) => {
      fallback = null;
      throw error;
    });
  return fallback;
}

/** `skipNative` is for a native detector that exists but keeps failing at runtime. */
export async function loadDetector({ skipNative = false } = {}): Promise<LoadedDetector> {
  const native = skipNative ? null : await createNativeDetector();
  if (native) return { native: true, detect: (source) => native.detect(source) };
  return loadFallback();
}
