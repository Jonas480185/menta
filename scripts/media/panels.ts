/**
 * The still images. A panel is laid out 1100 CSS pixels wide and rendered at twice that, so that
 * at the roughly 830 pixels GitHub gives it, the text inside the screens stays readable.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { addDays } from "../../src/lib/dates";
import { ROOT } from "../lib/app-server";
import { SCREENS_TODAY } from "../screens/clock";
import type { PersonaKey } from "../screens/fixtures";
import { DESKTOP, fakeCamera, scrollTo, type Camera, type Shot, type Theme } from "./capture";
import { dataUrl, phone } from "./frames";

export const PANEL_WIDTH = 1100;
/** The sentence the pictures of text entry use. */
export const MEAL = "200 g Lachs, 150 g Reis und Brokkoli";

interface Panel {
  name: string;
  /** Two themes give a `-light` and a `-dark` file, picked by the reader's GitHub theme. */
  themes: Theme[];
  body: (camera: Camera, theme: Theme) => Promise<string>;
}

const PALETTE = {
  light: { panel: "#ebefed", sheet: "#f6f8f7", text: "#121615", line: "#dbe1df" },
  dark: { panel: "#161b19", sheet: "#0b0f0e", text: "#eef2f0", line: "#2b3330" },
} as const;

const caption = (text: string) => `<div style="font:700 27px/1.2 Nunito;text-align:center">${text}</div>`;

const captioned = (content: string, text: string) =>
  `<figure style="margin:0;display:flex;flex-direction:column;align-items:center;gap:22px">${content}${caption(text)}</figure>`;

const row = (items: string[], gap: number) =>
  `<div style="display:flex;justify-content:center;align-items:flex-start;gap:${gap}px">${items.join("")}</div>`;

const lastWeek = addDays(SCREENS_TODAY, -9);

/** The Tagesband in the situations it has to handle, each from its own fictional account. */
const BAND_STATES: [PersonaKey, string][] = [
  ["empty", "Am Morgen"],
  ["partial", "Zwei Mahlzeiten"],
  ["counted", "Mit angerechneter Aktivität"],
  ["full", "Fast ausgeschöpft"],
  ["over", "Über dem Ziel"],
  ["many", "Sechs Mahlzeiten"],
];

async function tagesband(camera: Camera, theme: Theme): Promise<string> {
  const tiles: string[] = [];
  for (const [user, label] of BAND_STATES) {
    const png = await camera.shoot({
      user,
      theme,
      path: "/today",
      crop: ['[data-slot="band-balance"]', '[data-slot="tagesband"]'],
    });
    tiles.push(`<figure style="margin:0;background:${PALETTE[theme].sheet};border-radius:20px;padding:22px 24px 24px">
      <figcaption style="font:700 24px/1.2 Nunito;margin:0 8px 12px">${label}</figcaption>
      <img src="${dataUrl(png)}" style="display:block;width:100%">
    </figure>`);
  }
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:28px">${tiles.join("")}</div>`;
}

async function phones(camera: Camera, theme: Theme, shots: [Omit<Shot, "theme">, string][], zoom: number) {
  const items: string[] = [];
  for (const [shot, label] of shots) {
    items.push(captioned(await phone(await camera.shoot({ ...shot, theme }), theme, zoom), label));
  }
  return `<div style="padding:52px 0 40px">${row(items, shots.length === 2 ? 84 : 34)}</div>`;
}

/** Text entry up to the review list; nothing is saved. */
async function typeMeal(page: Page): Promise<void> {
  await page.getByRole("textbox", { name: "Was hast du gegessen?" }).fill(MEAL);
  await page.keyboard.press("Enter");
  await page.getByRole("list", { name: "Erkannte Lebensmittel" }).waitFor();
}

/** Opens the scan page with the drawn camera picture and waits until the viewfinder runs. */
async function viewfinder(page: Page): Promise<void> {
  await fakeCamera(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Kamera wird gestartet").waitFor({ state: "hidden" });
  await page.waitForTimeout(800);
}

export const PANELS: Panel[] = [
  {
    name: "hero",
    themes: ["light", "dark"],
    async body(camera, theme) {
      const shot = async (request: Omit<Shot, "theme" | "user">, zoom: number) =>
        phone(await camera.shoot({ user: "demo", theme, ...request }), theme, zoom);
      const side = 0.74;
      const [review, today, diary] = [
        await shot({ path: "/log/text", act: typeMeal }, side),
        await shot({ path: "/today" }, 0.86),
        await shot({ path: `/diary/${addDays(SCREENS_TODAY, -1)}` }, side),
      ];
      return `<div style="padding:44px 0;display:flex;justify-content:center;align-items:center;gap:28px">${review}${today}${diary}</div>`;
    },
  },
  { name: "tagesband", themes: ["light", "dark"], body: tagesband },
  {
    name: "passt-scan",
    themes: ["light", "dark"],
    body: (camera, theme) =>
      phones(
        camera,
        theme,
        [
          [{ user: "demo", path: "/today", act: scrollTo("Mahlzeiten", 0) }, "Passt noch"],
          [{ user: "demo", path: "/scan", act: viewfinder }, "Barcode scannen"],
        ],
        1,
      ),
  },
  {
    name: "auswertung",
    themes: ["light", "dark"],
    body: (camera, theme) =>
      phones(
        camera,
        theme,
        [
          [{ user: "demo", path: "/progress/energy" }, "Verbrauch"],
          [{ user: "demo", path: `/progress/week/${lastWeek}` }, "Wochenrückblick"],
        ],
        1,
      ),
  },
  {
    name: "desktop",
    themes: ["light", "dark"],
    async body(camera, theme) {
      const png = await camera.shoot({ user: "demo", theme, path: "/today", device: "desktop" });
      const width = PANEL_WIDTH - 48;
      return `<div style="padding:24px">
        <div style="border-radius:14px;overflow:hidden;border:1px solid ${PALETTE[theme].line};background:${PALETTE[theme].sheet};
            box-shadow:0 24px 48px -28px rgba(5,20,14,.45)">
          <div style="display:flex;gap:8px;padding:12px 16px;border-bottom:1px solid ${PALETTE[theme].line}">
            ${'<i style="width:11px;height:11px;border-radius:6px;background:#9aa5a1"></i>'.repeat(3)}
          </div>
          <img src="${dataUrl(png)}" style="display:block;width:${width - 2}px;height:${((width - 2) * DESKTOP.height) / DESKTOP.width}px">
        </div></div>`;
    },
  },
  {
    name: "dunkel",
    themes: ["dark"],
    body: (camera, theme) =>
      phones(
        camera,
        theme,
        [
          [{ user: "demo", path: "/today" }, "Heute"],
          [{ user: "demo", path: "/recipes" }, "Rezepte"],
          [{ user: "demo", path: "/progress" }, "Fortschritt"],
        ],
        0.79,
      ),
  },
];

/** The app's own two typefaces, taken from the build, so captions match the screens. */
export function appFonts(appUrl: string): string {
  const chunks = path.join(ROOT, ".next/static/chunks");
  const css = readdirSync(chunks)
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(path.join(chunks, name), "utf8"))
    .join("");
  const faces = css.match(/@font-face\{[^}]*\}/g) ?? [];
  return faces
    .filter((face) => /font-family:["']?(Inter|Nunito)["']?;/.test(face))
    .join("")
    .replaceAll("../media/", `${appUrl}/_next/static/media/`);
}

/** Renders HTML on the app's origin (fonts load without CORS) and returns the body as PNG. */
export async function compose(browser: Browser, appUrl: string, html: string, width: number, scale = 2) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: scale });
  try {
    const page = await context.newPage();
    const markup = `<!doctype html><meta charset="utf-8"><style>${appFonts(appUrl)}
      *{box-sizing:border-box}html,body{margin:0;background:transparent}</style><body>${html}</body>`;
    await page.route("**/__media", (route) => route.fulfill({ contentType: "text/html", body: markup }));
    await page.goto(`${appUrl}/__media`, { waitUntil: "networkidle" });
    await page.evaluate("document.fonts.ready");
    return await page.locator("body > *").first().screenshot({ omitBackground: true });
  } finally {
    await context.close();
  }
}

export async function renderPanel(opts: {
  browser: Browser;
  camera: Camera;
  appUrl: string;
  panel: Panel;
  theme: Theme;
  file: string;
}): Promise<void> {
  const { browser, camera, appUrl, panel, theme, file } = opts;
  const { panel: background, line, text } = PALETTE[theme];
  const html = `<div style="width:${PANEL_WIDTH}px;background:${background};color:${text};border:1px solid ${line};
      border-radius:28px;overflow:hidden">${await panel.body(camera, theme)}</div>`;
  const png = await compose(browser, appUrl, html, PANEL_WIDTH);
  await sharp(png).webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true }).toFile(file);
}
