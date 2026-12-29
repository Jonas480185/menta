/**
 * `pnpm media`: renders the images of the README into docs/media. It drives the production build
 * with the fictional accounts of the screenshot tool at its fixed clock, puts the screens on 3D
 * models in Blender and sets the headline. The apps on the displays are real screenshots; only
 * the camera picture of the scanner is drawn (see capture.ts).
 *
 *   pnpm media                 # everything
 *   pnpm media --only hero     # scenes whose name starts with a prefix, or "texteingabe"
 *   pnpm media --draft         # small and fast, into .shots/media
 *
 * Needs Blender 5; set BLENDER if it is not in the usual place.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { ensureBuild, freePort, isolatedEnv, ROOT, startApp } from "../lib/app-server";
import { browserChannel } from "../lib/browser";
import type { Fixtures } from "../screens/fixtures";
import { clockEnv, ensureSeed } from "../screens/seeded-db";
import { renderAnimation } from "./animation";
import { blender } from "./blender";
import { createCamera, type Camera } from "./capture";
import { createComposer, titleBlock, type Compose } from "./compose";
import { display } from "./frames";
import { checkDay, SCENES, type Scene } from "./scenes";

const { values: args } = parseArgs({
  options: { only: { type: "string" }, draft: { type: "boolean", default: false } },
});
const workDir = path.join(ROOT, ".shots/.work");
const outDir = path.join(ROOT, args.draft ? ".shots/media" : "docs/media");

/** Width of the layout the headline positions refer to. */
const LAYOUT = 1200;

async function renderScene(scene: Scene, camera: Camera, compose: Compose): Promise<string> {
  const dir = path.join(workDir, `scene-${scene.name}`);
  mkdirSync(dir, { recursive: true });
  for (const day of scene.days ?? []) {
    await camera.shoot({
      user: day.user,
      theme: "light",
      path: "/today",
      act: (page) => checkDay(page, day),
    });
  }
  for (const [name, shot] of Object.entries(scene.screens)) {
    const png = await camera.shoot(shot);
    const screen = shot.device === "desktop" ? png : await compose(await display(png, shot.theme), 3);
    writeFileSync(path.join(dir, `${name}.png`), screen);
  }
  for (const [name, html] of Object.entries(scene.labels ?? {})) {
    writeFileSync(path.join(dir, `${name}.png`), await compose(html, 3));
  }

  const model = path.join(dir, "render.png");
  const percent = args.draft ? 45 : 100;
  await blender({
    scene: scene.name,
    dir,
    out: model,
    size: scene.size,
    percent,
    samples: args.draft ? 32 : 96,
    day: scene.days?.[0],
    days: scene.days,
  });

  const { width, height } = await sharp(model).metadata();
  const { text, on, size } = scene.headline;
  const ratio = LAYOUT / scene.size[0];
  const overlay = await compose(
    `<div style="width:${LAYOUT}px;height:${scene.size[1] * ratio}px;position:relative">
      ${titleBlock(text, on, size)}
    </div>`,
    2,
  );
  const mask = Buffer.from(
    `<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${(28 * width) / LAYOUT}"/></svg>`,
  );
  const file = path.join(outDir, `${scene.name}.webp`);
  await sharp(model)
    .ensureAlpha()
    .composite([
      { input: await sharp(overlay).resize(width, height, { fit: "fill" }).toBuffer() },
      { input: mask, blend: "dest-in" },
    ])
    .webp({ quality: 88, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile(file);
  return file;
}

async function main() {
  const wanted = (name: string) => !args.only || args.only.split(",").some((p) => name.startsWith(p));
  mkdirSync(workDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  console.log(`build ${await ensureBuild()}`);
  const seed = await ensureSeed(workDir);
  const fixtures = JSON.parse(readFileSync(path.join(seed.dir, "fixtures.json"), "utf8")) as Fixtures;
  const browser = await chromium.launch({ channel: browserChannel() });
  const runDir = path.join(workDir, `media-${process.pid}`);
  cpSync(path.join(seed.dir, "pglite"), path.join(runDir, "pglite"), { recursive: true });
  const server = await startApp(await freePort(), isolatedEnv(path.join(runDir, "pglite"), clockEnv));
  const report = (file: string) =>
    console.log(`${path.relative(ROOT, file)} ${Math.round(statSync(file).size / 1024)} kB`);

  try {
    const camera = createCamera(browser, server.url, fixtures);
    const compose = createComposer(browser, server.url);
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
    for (const scene of SCENES.filter((s) => wanted(s.name))) {
      report(await renderScene(scene, camera, compose));
    }
    // Last, because it saves a meal.
    if (wanted("texteingabe")) {
      const file = path.join(outDir, "texteingabe.webp");
      await renderAnimation({ camera, compose, file });
      report(file);
    }
  } finally {
    await browser.close().catch(() => {});
    await server.stop();
    rmSync(runDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
