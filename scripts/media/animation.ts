/**
 * The animated demonstration of text entry: Today, a sentence being typed, the review list,
 * logging it, and Today with the new meal in the band. Every frame is a screenshot of the running app.
 */
import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import type { Camera, Theme } from "./capture";
import { phone, PHONE_OUTER } from "./frames";
import { compose, MEAL } from "./panels";

const THEME: Theme = "light";
const ZOOM = 0.8;
/** Room around the phone for its ring and shadow. */
const MARGIN = 14;

interface Frame {
  png: Buffer;
  /** How long it stays, in milliseconds. */
  ms: number;
}

export async function renderAnimation(opts: {
  browser: Browser;
  camera: Camera;
  appUrl: string;
  file: string;
}): Promise<void> {
  const { browser, camera, appUrl, file } = opts;
  const context = await camera.open("demo", THEME, "phone");
  const frames: Frame[] = [];
  const snap = async (page: Page, ms: number) => {
    await page.waitForTimeout(400);
    frames.push({ png: await page.screenshot({ animations: "disabled" }), ms });
  };

  try {
    const page = await context.newPage();
    await page.goto("/today", { waitUntil: "networkidle" });
    await page.evaluate("document.fonts.ready");
    await snap(page, 2200);

    const field = page.getByRole("textbox", { name: "Was hast du gegessen?" });
    await field.click();
    await snap(page, 500);
    for (let i = 0; i < MEAL.length; i += 3) {
      await field.pressSequentially(MEAL.slice(i, i + 3));
      await snap(page, 110);
    }
    frames[frames.length - 1].ms = 900;

    await field.press("Enter");
    await page.getByRole("list", { name: "Erkannte Lebensmittel" }).waitFor();
    await snap(page, 3200);

    await page.getByRole("button", { name: /Einträge loggen/ }).click();
    await page.waitForURL("**/today");
    await page
      .getByRole("link", { name: /Abendessen/ })
      .first()
      .waitFor();
    await page.waitForLoadState("networkidle");
    await page.evaluate("window.scrollTo(0, 0)");
    await snap(page, 4000);
  } finally {
    await context.close();
  }

  const width = Math.ceil(PHONE_OUTER.width * ZOOM) + 2 * MARGIN;
  const composed: Buffer[] = [];
  for (const frame of frames) {
    const html = `<div style="width:${width}px;padding:${MARGIN}px">${await phone(frame.png, THEME, ZOOM)}</div>`;
    composed.push(await compose(browser, appUrl, html, width, 1.75));
  }
  await sharp(composed, { join: { animated: true } })
    .webp({ quality: 82, alphaQuality: 90, effort: 5, loop: 0, delay: frames.map((f) => f.ms) })
    .toFile(file);
}
