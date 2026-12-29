/** Turns HTML into a picture, with the app's own typefaces. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Browser } from "@playwright/test";
import { ROOT } from "../lib/app-server";

/** Inter and Nunito, taken from the build, so captions match the screens. */
function appFonts(appUrl: string): string {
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

export type Compose = (html: string, scale?: number) => Promise<Buffer>;

/** Renders the first element on the app's origin (fonts load without CORS) with a clear background. */
export function createComposer(browser: Browser, appUrl: string): Compose {
  return async (html, scale = 2) => {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 900 },
      deviceScaleFactor: scale,
    });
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
  };
}

const INK = { light: "#042B1F", dark: "#F6F8F7" } as const;

/** Logo and headline in the top left corner, the same on every image (1200 pixels wide). */
export function titleBlock(text: string, on: "light" | "dark", size: number): string {
  const logo = readFileSync(path.join(ROOT, `public/brand/menta-lockup-${on}.svg`)).toString("base64");
  return `<div style="position:absolute;left:76px;top:56px;white-space:nowrap;color:${INK[on]}">
    <img src="data:image/svg+xml;base64,${logo}" style="display:block;height:50px;margin-left:-3px">
    <div style="margin-top:34px;font:800 ${size}px/1.02 Nunito;letter-spacing:-.025em">${text}</div>
  </div>`;
}
