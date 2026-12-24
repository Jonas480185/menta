// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createZXingDetector = vi.hoisted(() => vi.fn());
vi.mock("./zxing-detector", () => ({ createZXingDetector }));

const zxing = { detect: vi.fn(async () => []) };

function stubNative(formats: string[]) {
  const constructed = vi.fn();
  class Native {
    static getSupportedFormats = async () => formats;
    constructor(options: { formats: string[] }) {
      constructed(options.formats);
    }
    detect = async () => [];
  }
  window.BarcodeDetector = Native;
  return constructed;
}

/** The fallback is cached per module instance, so every test gets a fresh one. */
const load = async () => (await import("./detector")).loadDetector;

beforeEach(() => {
  vi.resetModules();
  createZXingDetector.mockReset().mockResolvedValue(zxing);
});
afterEach(() => {
  delete window.BarcodeDetector;
});

describe("loadDetector", () => {
  it("uses the native detector when it reads EAN, without loading ZXing", async () => {
    const constructed = stubNative(["qr_code", "ean_13", "ean_8", "upc_e"]);
    expect((await (await load())()).native).toBe(true);
    expect(constructed).toHaveBeenCalledWith(["ean_13", "ean_8", "upc_e"]);
    expect(createZXingDetector).not.toHaveBeenCalled();
  });

  it.each([[[]], [["qr_code"]]])("falls back when the native detector only reads %j", async (formats) => {
    stubNative(formats);
    expect((await (await load())()).native).toBe(false);
  });

  it("falls back without a native detector and loads ZXing only once", async () => {
    const loadDetector = await load();
    await loadDetector();
    await loadDetector();
    expect(createZXingDetector).toHaveBeenCalledTimes(1);
  });

  it("can skip a native detector that fails at runtime", async () => {
    stubNative(["ean_13", "ean_8"]);
    expect((await (await load())({ skipNative: true })).native).toBe(false);
  });

  it("retries after a failed download", async () => {
    createZXingDetector.mockRejectedValueOnce(new Error("offline"));
    const loadDetector = await load();
    await expect(loadDetector()).rejects.toThrow("offline");
    await expect(loadDetector()).resolves.toMatchObject({ native: false });
  });
});
