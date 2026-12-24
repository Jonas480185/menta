/**
 * Decodes real EAN-13 images in Chrome against the production build and its CSP, with the native
 * BarcodeDetector removed: the path every iPhone and Firefox user takes. Needs Google Chrome.
 * Run the server with FOOD_EXTERNAL_PROVIDERS_ENABLED=false so both codes stay unknown.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const CAMERA_EAN = "4012345678901";
const PHOTO_EAN = "2012345678903";

/** Bar pattern of an EAN-13 (1 = black), written out here so the test does not rely on the decoder. */
function ean13Modules(code: string): string {
  const left = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" ");
  const parity = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split(" ");
  const right = left.map((bits) => bits.replace(/./g, (b) => (b === "1" ? "0" : "1")));
  const digits = [...code].map(Number);
  const first = digits
    .slice(1, 7)
    .map((d, i) => (parity[digits[0]][i] === "L" ? left[d] : [...right[d]].reverse().join("")));
  const second = digits.slice(7).map((d) => right[d]);
  return `101${first.join("")}01010${second.join("")}101`;
}

const WIDTH = 640;
const HEIGHT = 480;
const MODULE = 4;

/** One grey frame in the Y4M format Chrome accepts as a fake camera; it loops the file. */
function writeCameraFile(path: string, code: string) {
  const modules = ean13Modules(code);
  const x0 = (WIDTH - modules.length * MODULE) / 2;
  const luma = Buffer.alloc(WIDTH * HEIGHT, 255);
  for (let y = 140; y < 340; y++) {
    for (let x = 0; x < modules.length * MODULE; x++) {
      if (modules[Math.floor(x / MODULE)] === "1") luma[y * WIDTH + x0 + x] = 0;
    }
  }
  const chroma = Buffer.alloc((WIDTH * HEIGHT) / 2, 128);
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420jpeg\nFRAME\n`),
      luma,
      chroma,
    ]),
  );
}

const cameraFile = join(tmpdir(), `menta-ean13-${process.pid}.y4m`);
writeCameraFile(cameraFile, CAMERA_EAN);

test.use({
  channel: "chrome",
  permissions: ["camera"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-video-capture=${cameraFile}`,
    ],
  },
});

async function signUp(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("E2E");
  await page
    .getByLabel("E-Mail")
    .fill(`scan-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`);
  await page.getByLabel("Passwort", { exact: true }).fill("sicheres-passwort-1");
  await page.getByRole("button", { name: /konto erstellen/i }).click();
  await page.waitForURL("**/onboarding");
  await page.getByRole("button", { name: "Starten" }).click();
  await page.getByRole("radio", { name: /Abnehmen/ }).click();
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: /Los geht/ }).click();
  await page.waitForURL("**/today");
}

/** Removes the native detector and records what the scan page loads and what the CSP blocks. */
async function observe(page: Page) {
  const requests: string[] = [];
  const violations: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  await page.addInitScript(() => {
    delete (window as { BarcodeDetector?: unknown }).BarcodeDetector;
  });
  return { requests, violations, wasm: () => requests.filter((url) => url.endsWith(".wasm")) };
}

function expectSelfHosted(seen: Awaited<ReturnType<typeof observe>>, baseURL: string) {
  const origin = new URL(baseURL).origin;
  expect(seen.wasm()).toHaveLength(1);
  expect(seen.requests.filter((url) => url.startsWith("http") && !url.startsWith(origin))).toEqual([]);
  expect(seen.violations).toEqual([]);
}

test("live camera scan decodes with the self hosted WASM decoder", async ({ page, baseURL }) => {
  const seen = await observe(page);
  await signUp(page);
  expect(seen.wasm()).toEqual([]);

  const response = await page.goto("/scan");
  expect(response?.headers()["content-security-policy"]).toContain("'wasm-unsafe-eval'");
  expect(response?.headers()["content-security-policy"]).not.toContain("'unsafe-eval'");

  await page.waitForURL(`**/foods/new?barcode=${CAMERA_EAN}&from=log`);
  expectSelfHosted(seen, baseURL!);
});

test("a chosen photo is decoded when the camera is denied", async ({ page, baseURL }) => {
  const seen = await observe(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("denied", "NotAllowedError");
    };
  });
  await signUp(page);
  await page.goto("/scan");
  await expect(page.getByRole("status")).toContainText("Kein Zugriff auf die Kamera.");

  const png = await page.evaluate((modules) => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1800;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    [...modules].forEach((bit, i) => bit === "1" && context.fillRect(440 + i * 16, 500, 16, 800));
    return canvas.toDataURL("image/png").split(",")[1];
  }, ean13Modules(PHOTO_EAN));

  await page
    .getByLabel("Foto mit Barcode")
    .setInputFiles({ name: "code.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.waitForURL(`**/foods/new?barcode=${PHOTO_EAN}&from=log`);
  expectSelfHosted(seen, baseURL!);
});
