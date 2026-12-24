import { BarcodeDetector, prepareZXingModule, purgeZXingModule } from "barcode-detector/ponyfill";
import type { BarcodeFormat } from "barcode-detector/ponyfill";

/**
 * Emitted by the bundler as a hashed static file on our own origin. By default the library would
 * fetch it from a public CDN, which the CSP blocks and which would leak scans' timing to a third party.
 * The `zxing-wasm` version in package.json has to match the one `barcode-detector` depends on.
 */
const wasmUrl = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url);

export async function createZXingDetector(formats: readonly BarcodeFormat[]): Promise<BarcodeDetector> {
  try {
    await prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl.href : prefix + path),
      },
      fireImmediately: true,
    });
  } catch (error) {
    // The library caches the rejected module; drop it so that a retry downloads again.
    purgeZXingModule();
    throw error;
  }
  return new BarcodeDetector({ formats: [...formats] });
}
