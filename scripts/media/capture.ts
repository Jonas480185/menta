/** Takes the raw app screenshots the images are built from. */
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
}

export function createCamera(browser: Browser, baseURL: string, fixtures: Fixtures) {
  async function open(user: PersonaKey, theme: Theme, device: "phone" | "desktop"): Promise<BrowserContext> {
    const phone = device === "phone";
    const context = await browser.newContext({
      baseURL,
      viewport: phone ? { width: PHONE.width, height: PHONE.height - PHONE.statusBar } : DESKTOP,
      isMobile: phone,
      hasTouch: phone,
      // High enough that an image only ever scales a picture down.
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
      return await page.screenshot({ animations: "disabled", caret: "hide" });
    } finally {
      await context.close();
    }
  }

  return { open, shoot };
}

export type Camera = ReturnType<typeof createCamera>;

/** Not a real product: the last digit is a wrong check digit. */
export const BARCODE = "4 012345 678900";

/**
 * Bars that look like an EAN-13 code, as ones and zeros. The first digit is left out of the pattern,
 * so nothing decodes and the scanner keeps looking.
 */
export function eanBars(): string {
  const left = "0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011".split(" ");
  const digits = [...BARCODE.replaceAll(" ", "")].slice(1).map((digit, i) => {
    const bits = left[Number(digit)];
    return i < 6 ? bits : bits.replace(/./g, (bit) => (bit === "1" ? "0" : "1"));
  });
  return `101${digits.slice(0, 6).join("")}01010${digits.slice(6).join("")}101`;
}

/**
 * Stands in for the camera, which a headless browser does not have: the label of the package in
 * the scene. It never decodes, so the viewfinder stays on screen.
 */
export async function fakeCamera(page: Page): Promise<void> {
  await page.addInitScript(
    ({ bars, digits }) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 960;
        canvas.height = 720;
        const context = canvas.getContext("2d")!;
        // No named functions in here: the script is serialized into the page.
        setInterval(() => {
          context.fillStyle = "#f7d45c";
          context.fillRect(0, 0, 960, 720);
          context.fillStyle = "#d99b1c";
          context.beginPath();
          context.ellipse(830, 90, 110, 66, 0.5, 0, 7);
          context.ellipse(150, 60, 110, 66, -0.4, 0, 7);
          context.fill();
          context.fillStyle = "#fffdf6";
          context.fillRect(170, 190, 620, 340);
          context.fillStyle = "#171717";
          for (let i = 0; i < bars.length; i++) {
            if (bars[i] === "1") context.fillRect(242 + i * 5, 250, 5, 200);
          }
          context.font = "500 36px Inter, sans-serif";
          context.textAlign = "center";
          context.fillText(digits, 480, 498);
        }, 100);
        return canvas.captureStream(10);
      };
    },
    { bars: eanBars(), digits: BARCODE },
  );
}
