/**
 * The still images: which app screens and labels each scene needs, and the line of text on top.
 * The models, the light and the camera are in render.py.
 */
import type { Page } from "@playwright/test";
import { addDays } from "../../src/lib/dates";
import { SCREENS_TODAY } from "../screens/clock";
import type { PersonaKey } from "../screens/fixtures";
import { BARCODE, eanBars, fakeCamera, type Shot } from "./capture";

/** A day as the band shows it, in kcal. Checked against the page before it is drawn. */
interface Day {
  user: PersonaKey;
  title: string;
  names: string[];
  meals: number[];
  target: number;
  activity?: number;
}

export interface Scene {
  name: string;
  size: [number, number];
  /** App screens by the name render.py uses. */
  screens: Record<string, Shot>;
  /** Printed on the models, as HTML with a clear background. */
  labels?: Record<string, string>;
  days?: Day[];
  /** Set below the logo; `on` is the brightness of the backdrop. */
  headline: { text: string; on: "light" | "dark"; size: number };
}

const TODAY: Day = {
  user: "demo",
  title: "Heute",
  names: ["Frühstück", "Mittagessen", "Snacks"],
  meals: [498, 670, 140],
  target: 2200,
};

const BAND_DAYS: Day[] = [
  { user: "partial", title: "Zwei Mahlzeiten", names: [], meals: [490, 690], target: 2200 },
  {
    user: "counted",
    title: "Mit Aktivität",
    names: [],
    meals: [490, 690, 614, 238],
    target: 2200,
    activity: 432,
  },
  { user: "over", title: "Über dem Ziel", names: [], meals: [490, 690, 1162, 747], target: 2200 },
];

const text = (html: string, size: number, color = "#0B2C21") =>
  `<div style="display:inline-block;padding:2px;white-space:nowrap;font:800 ${size}px/1.1 Nunito;color:${color}">${html}</div>`;

const mealLabel = (name: string, kcal: number) =>
  text(`${name}<br><span style="font:600 44px/1.2 Inter">${kcal} kcal</span>`, 50, "#042B1F");

function dayTitle(day: Day): string {
  const eaten = day.meals.reduce((sum, kcal) => sum + kcal, 0);
  const left = day.target + (day.activity ?? 0) - eaten;
  const number = Math.abs(left).toLocaleString("de-DE");
  const words = left < 0 ? `${number} kcal darüber` : `${number} kcal übrig`;
  const color = left < 0 ? "#FFB184" : "#A6ECD1";
  return text(
    `${day.title} <span style="font:600 46px/1.1 Inter;color:${color};margin-left:14px">${words}</span>`,
    54,
    "#F6F8F7",
  );
}

/** An invented package. Its code has a wrong check digit, like the one the drawn camera sees. */
const PACKAGE = `<div style="width:720px;height:1020px;padding:64px 60px;background:#F7D45C;color:#3A2A05;position:relative">
  <div style="font:900 104px/.95 Nunito;letter-spacing:-3px">Hafer-<br>flocken</div>
  <div style="font:600 34px/1.3 Inter;margin-top:26px">zart, 500 g</div>
  <svg viewBox="0 0 720 1020" style="position:absolute;inset:0" fill="#D99B1C">
    ${[
      [430, 520, -30],
      [560, 440, 20],
      [600, 600, -55],
      [330, 640, 35],
      [480, 690, 5],
      [170, 560, -15],
      [110, 700, 50],
      [620, 780, 25],
    ]
      .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="62" ry="38" transform="rotate(${r} ${x} ${y})"/>`)
      .join("")}
  </svg>
  <div style="position:absolute;left:60px;bottom:60px;background:#FFFDF6;border-radius:8px;padding:22px 26px 12px">
    <svg width="285" height="120" viewBox="0 0 95 40" preserveAspectRatio="none" fill="#171717">
      ${[...eanBars()].map((bar, i) => (bar === "1" ? `<rect x="${i}" width="1.02" height="40"/>` : "")).join("")}
    </svg>
    <div style="font:500 24px/1.4 Inter;letter-spacing:4px;text-align:center;color:#171717">${BARCODE}</div>
  </div>
</div>`;

/** Opens the scan page with the drawn camera picture and waits until the viewfinder runs. */
async function viewfinder(page: Page): Promise<void> {
  await fakeCamera(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Kamera wird gestartet").waitFor({ state: "hidden" });
  await page.waitForTimeout(800);
}

const demo = { user: "demo", theme: "light" } as const;

export const SCENES: Scene[] = [
  {
    name: "hero",
    size: [2400, 1350],
    screens: { today: { ...demo, path: "/today" } },
    days: [TODAY],
    labels: Object.fromEntries(TODAY.meals.map((kcal, i) => [`meal-${i}`, mealLabel(TODAY.names[i], kcal)])),
    headline: { text: "Sieh sofort, was<br>heute noch passt.", on: "light", size: 80 },
  },
  {
    name: "tagesband",
    size: [2400, 1600],
    screens: {},
    days: BAND_DAYS,
    labels: Object.fromEntries(BAND_DAYS.map((day, i) => [`day-${i}`, dayTitle(day)])),
    headline: { text: "Jede Mahlzeit füllt den Balken.", on: "dark", size: 64 },
  },
  {
    name: "scan",
    size: [2400, 1350],
    screens: { scan: { ...demo, path: "/scan", act: viewfinder } },
    labels: { pack: PACKAGE },
    headline: { text: "Barcode<br>scannen statt<br>tippen.", on: "light", size: 66 },
  },
  {
    name: "auswertung",
    size: [2400, 1350],
    screens: {
      energy: { ...demo, path: "/progress/energy" },
      week: { ...demo, path: `/progress/week/${addDays(SCREENS_TODAY, -9)}` },
    },
    headline: { text: "Lerne deinen<br>Verbrauch<br>kennen.", on: "light", size: 84 },
  },
  {
    name: "desktop",
    size: [2400, 1350],
    screens: {
      desktop: { user: "demo", theme: "dark", path: "/today", device: "desktop" },
      "today-dark": { user: "demo", theme: "dark", path: "/today" },
    },
    headline: { text: "Den ganzen Tag<br>an deiner Seite.", on: "dark", size: 43 },
  },
];

/** Fails when the drawn day and the app disagree, for example after a change of the seed. */
export async function checkDay(page: Page, day: Day): Promise<void> {
  const shown = await page.locator('[data-slot="tagesband"]').first().innerText();
  const label = (await page.locator('[data-slot="tagesband"]').first().textContent()) ?? "";
  const eaten = day.meals.reduce((sum, kcal) => sum + kcal, 0);
  for (const value of [...day.meals, eaten, day.target, ...(day.activity ? [day.activity] : [])]) {
    const number = value.toLocaleString("de-DE");
    if (!shown.includes(number) && !label.includes(number)) {
      throw new Error(`${day.title}: the page does not show ${number}`);
    }
  }
}
