/**
 * The animated demonstration of text entry: Today, a sentence being typed, the review list,
 * logging it, and Today with the new meal in the band. Every frame is a screenshot of the running app.
 */
import type { Page } from "@playwright/test";
import sharp from "sharp";
import type { Camera } from "./capture";
import { titleBlock, type Compose } from "./compose";
import { flatPhone } from "./frames";

const MEAL = "200 g Lachs, 150 g Reis und Brokkoli";
const CURSOR = '<span style="border-left:4px solid #167957;margin-left:3px"></span>';
/** What the app makes of the sentence, checked against the page while recording. */
const FOODS = ["Lachs, gebraten", "Reis, weiß (gekocht)", "Brokkoli"];
const FOUND = FOODS.map((food) => `<div>${food}</div>`).join("");
const LOGGED = "658 kcal eingetragen,<br>noch 234 übrig.";

interface Frame {
  png: Buffer;
  /** Set large next to the phone. */
  caption: string;
  /** How long it stays, in milliseconds. */
  ms: number;
}

export async function renderAnimation(opts: {
  camera: Camera;
  compose: Compose;
  file: string;
}): Promise<void> {
  const { camera, compose, file } = opts;
  const context = await camera.open("demo", "light", "phone");
  const frames: Frame[] = [];
  const snap = async (page: Page, ms: number, caption: string) => {
    await page.waitForTimeout(400);
    frames.push({ png: await page.screenshot({ animations: "disabled" }), ms, caption });
  };

  try {
    const page = await context.newPage();
    await page.goto("/today", { waitUntil: "networkidle" });
    await page.evaluate("document.fonts.ready");
    await snap(page, 1600, "");

    const field = page.getByRole("textbox", { name: "Was hast du gegessen?" });
    await field.click();
    await snap(page, 400, CURSOR);
    for (let i = 0; i < MEAL.length; i += 3) {
      await field.pressSequentially(MEAL.slice(i, i + 3));
      await snap(page, 110, MEAL.slice(0, i + 3) + CURSOR);
    }
    frames[frames.length - 1].ms = 900;

    await field.press("Enter");
    await page.getByRole("list", { name: "Erkannte Lebensmittel" }).waitFor();
    for (const food of FOODS) await page.getByText(food).first().waitFor();
    await snap(page, 3200, FOUND);

    await page.getByRole("button", { name: /Einträge loggen/ }).click();
    await page.waitForURL("**/today");
    await page
      .getByRole("link", { name: /Abendessen/ })
      .first()
      .waitFor();
    await page.waitForLoadState("networkidle");
    await page.evaluate("window.scrollTo(0, 0)");
    for (const kcal of ["658", "234"]) await page.getByText(kcal).locator("visible=true").first().waitFor();
    await snap(page, 4000, LOGGED);
  } finally {
    await context.close();
  }

  const composed: Buffer[] = [];
  for (const frame of frames) {
    composed.push(
      await compose(
        `<div style="width:1200px;height:675px;overflow:hidden;position:relative;border-radius:28px;background:#A6ECD1;color:#042B1F">
          ${titleBlock("Ein Satz reicht für<br>die ganze Mahlzeit.", "light", 60)}
          <div style="position:absolute;left:76px;top:334px;width:590px;font:600 40px/1.35 Inter;letter-spacing:-.8px">${frame.caption}</div>
          <div style="position:absolute;left:748px;top:54px">${await flatPhone(frame.png, "light", 0.9)}</div>
        </div>`,
        1.5,
      ),
    );
  }
  await sharp(composed, { join: { animated: true } })
    .webp({ quality: 80, alphaQuality: 90, effort: 5, loop: 0, delay: frames.map((f) => f.ms) })
    .toFile(file);
}
