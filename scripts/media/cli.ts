/**
 * `pnpm media`: renders the images of the README into docs/media. It drives the production build
 * with the fictional accounts of the screenshot tool at its fixed clock, then composes panels
 * with device frames. Nothing is mocked except the camera picture (see capture.ts).
 *
 *   pnpm media                 # everything
 *   pnpm media --only hero     # panels whose name starts with a prefix, or "animation"
 */
import { cpSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { ensureBuild, freePort, isolatedEnv, ROOT, startApp } from "../lib/app-server";
import { browserChannel } from "../lib/browser";
import type { Fixtures } from "../screens/fixtures";
import { clockEnv, ensureSeed } from "../screens/seeded-db";
import { renderAnimation } from "./animation";
import { createCamera, type Camera } from "./capture";
import { PANELS, renderPanel } from "./panels";

const { values: args } = parseArgs({ options: { only: { type: "string" } } });
const workDir = path.join(ROOT, ".shots/.work");
const outDir = path.join(ROOT, "docs/media");

async function main() {
  const wanted = (name: string) => !args.only || args.only.split(",").some((p) => name.startsWith(p));
  mkdirSync(workDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  console.log(`build ${await ensureBuild()}`);
  const seed = await ensureSeed(workDir);
  const fixtures = JSON.parse(readFileSync(path.join(seed.dir, "fixtures.json"), "utf8")) as Fixtures;
  const browser = await chromium.launch({ channel: browserChannel() });
  const report = (file: string) =>
    console.log(`${path.relative(ROOT, file)} ${Math.round(statSync(file).size / 1024)} kB`);

  /** Serves the app on a fresh copy of the seeded database for the duration of `work`. */
  async function withApp(work: (camera: Camera, appUrl: string) => Promise<void>) {
    const runDir = path.join(workDir, `media-${process.pid}`);
    cpSync(path.join(seed.dir, "pglite"), path.join(runDir, "pglite"), { recursive: true });
    const server = await startApp(await freePort(), isolatedEnv(path.join(runDir, "pglite"), clockEnv));
    try {
      const camera = createCamera(browser, server.url, fixtures);
      // Today opens with a one-off note about the first achievement; close it like a user would.
      await camera.shoot({
        user: "demo",
        theme: "light",
        path: "/today",
        act: async (page) => {
          await page.getByRole("button", { name: "Hinweis ausblenden" }).click();
          await page.waitForLoadState("networkidle");
        },
      });
      await work(camera, server.url);
    } finally {
      await server.stop();
      rmSync(runDir, { recursive: true, force: true });
    }
  }

  try {
    const panels = PANELS.filter((p) => wanted(p.name));
    if (panels.length > 0) {
      await withApp(async (camera, appUrl) => {
        for (const panel of panels) {
          for (const theme of panel.themes) {
            const suffix = panel.themes.length > 1 ? `-${theme}` : "";
            const file = path.join(outDir, `${panel.name}${suffix}.webp`);
            await renderPanel({ browser, camera, appUrl, panel, theme, file });
            report(file);
          }
        }
      });
    }
    if (wanted("animation")) {
      // The animation saves a meal, so each theme starts from the seeded diary again.
      for (const theme of ["light", "dark"] as const) {
        await withApp(async (camera, appUrl) => {
          const file = path.join(outDir, `texteingabe-${theme}.webp`);
          await renderAnimation({ browser, camera, appUrl, theme, file });
          report(file);
        });
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
