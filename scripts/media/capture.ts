/** Takes the raw app screenshots the panels are built from. */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { SCREENS_NOW, SCREENS_TIMEZONE } from "../screens/clock";
import type { Fixtures, PersonaKey } from "../screens/fixtures";

export type Theme = "light" | "dark";

/** A phone screen is 390 × 844; the frame draws the status bar above what the browser shows. */
export const PHONE = { width: 390, height: 844, statusBar: 44 } as const;
export const DESKTOP = { width: 1180, height: 760 } as const;

export interface Shot {
  user: PersonaKey;
  path: string;
  theme: Theme;
  device?: "phone" | "desktop";
  /** Interaction before the picture is taken. */
  act?: (page: Page) => Promise<void>;
  /** Picture of these elements only, instead of the whole screen. */
  crop?: string[];
}

export function createCamera(browser: Browser, baseURL: string, fixtures: Fixtures) {
  async function open(user: PersonaKey, theme: Theme, device: "phone" | "desktop"): Promise<BrowserContext> {
    const phone = device === "phone";
    const context = await browser.newContext({
      baseURL,
      viewport: phone ? { width: PHONE.width, height: PHONE.height - PHONE.statusBar } : DESKTOP,
      isMobile: phone,
      hasTouch: phone,
      // High enough that a panel only ever scales a picture down.
      deviceScaleFactor: phone ? 3 : 2,
      colorScheme: theme,
      reducedMotion: "reduce",
      locale: "de-DE",
      timezoneId: SCREENS_TIMEZONE,
      bypassCSP: true,
    });
    await context.clock.setFixedTime(new Date(SCREENS_NOW));
    await context.addCookies([
      { ...fixtures.personas[user].cookie, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
    ]);
    return context;
  }

  async function shoot(shot: Shot): Promise<Buffer> {
    const context = await open(shot.user, shot.theme, shot.device ?? "phone");
    try {
      const page = await context.newPage();
      await page.goto(shot.path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await shot.act?.(page);
      await page.waitForTimeout(600); // springs and charts
      if (!shot.crop) return await page.screenshot({ animations: "disabled", caret: "hide" });
      const boxes = await Promise.all(shot.crop.map((s) => page.locator(s).first().boundingBox()));
      const found = boxes.filter((box) => box !== null);
      if (found.length !== shot.crop.length) throw new Error(`${shot.path}: crop target missing`);
      const left = Math.min(...found.map((b) => b.x));
      const top = Math.min(...found.map((b) => b.y));
      const right = Math.max(...found.map((b) => b.x + b.width));
      const bottom = Math.max(...found.map((b) => b.y + b.height));
      return await page.screenshot({
        animations: "disabled",
        fullPage: true,
        clip: { x: left - 8, y: top - 8, width: right - left + 16, height: bottom - top + 16 },
      });
    } finally {
      await context.close();
    }
  }

  return { open, shoot };
}

export type Camera = ReturnType<typeof createCamera>;

/** Puts an element at a given height of the screen, so the telling part is what shows. */
export const scrollTo =
  (heading: string, offset: number) =>
  async (page: Page): Promise<void> => {
    const element = page.getByRole("heading", { name: heading });
    await element.waitFor();
    await element.evaluate((node, top) => {
      window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - top);
    }, offset);
  };

/**
 * Stands in for the camera, which a headless browser does not have: a drawn package with the bars
 * of an EAN-13 code. Its check digit is deliberately wrong, so the scanner keeps looking and the
 * viewfinder stays on screen.
 */
export async function fakeCamera(page: Page): Promise<void> {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 720;
      const context = canvas.getContext("2d")!;
      const left = [
        "0001101",
        "0011001",
        "0010011",
        "0111101",
        "0100011",
        "0110001",
        "0101111",
        "0111011",
        "0110111",
        "0001011",
      ];
      const code = "4012345678900";
      let bars = "101";
      for (let i = 1; i <= 6; i++) bars += left[Number(code[i])];
      bars += "01010";
      for (let i = 7; i <= 12; i++)
        bars += left[Number(code[i])].replace(/./g, (b) => (b === "1" ? "0" : "1"));
      bars += "101";
      // No named functions in here: the script is serialized into the page.
      setInterval(() => {
        context.fillStyle = "#4a4640";
        context.fillRect(0, 0, 960, 720);
        context.fillStyle = "#e9e5dc";
        context.fillRect(170, 190, 620, 340);
        context.fillStyle = "#171717";
        for (let i = 0; i < bars.length; i++) {
          if (bars[i] === "1") context.fillRect(242 + i * 5, 250, 5, 200);
        }
        context.font = "36px monospace";
        context.textAlign = "center";
        context.fillText("4 012345 678900", 480, 495);
      }, 100);
      return canvas.captureStream(10);
    };
  });
}
