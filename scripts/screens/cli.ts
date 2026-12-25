/**
 * `pnpm screens`: renders every UI state (states.ts) in light and dark at phone and desktop
 * size, plus one contact sheet per area, against a production build on a throwaway database.
 *
 *   pnpm screens                          # everything into .shots/
 *   pnpm screens --only today,diary-over  # states whose "area-name" starts with a prefix
 *   pnpm screens --out .shots/after --scale 2
 *   --reuse (keep any existing build)  --rebuild  --reseed  --concurrency 4  --list
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ensureBuild, freePort, hashPaths, isolatedEnv, ROOT, run, startApp } from "../lib/app-server";
import { browserChannel } from "../lib/browser";
import { SCREENS_NOW, SCREENS_TIMEZONE } from "./clock";
import type { Fixtures, PersonaKey } from "./fixtures";
import { buildSheets, type Shot } from "./sheets";
import { STATES, type Device, type ScreenState } from "./states";

const VIEWPORTS = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
} as const;
const THEMES = ["light", "dark"] as const;
const SHOT_NAME = /-(mobile|desktop)-(light|dark)\.png$/;

const { values: args } = parseArgs({
  options: {
    only: { type: "string" },
    out: { type: "string", default: ".shots" },
    scale: { type: "string", default: "1" },
    concurrency: { type: "string", default: "5" },
    reuse: { type: "boolean", default: false },
    rebuild: { type: "boolean", default: false },
    reseed: { type: "boolean", default: false },
    list: { type: "boolean", default: false },
  },
});

const workDir = path.join(ROOT, ".shots/.work");
const outDir = path.resolve(args.out);
const sheetDir = path.join(outDir, "_sheets");

const clockEnv = {
  SCREENS_NOW,
  TZ: SCREENS_TIMEZONE,
  NODE_OPTIONS:
    `${process.env.NODE_OPTIONS ?? ""} --require "${path.join(__dirname, "fixed-clock.cjs")}"`.trim(),
};

/** Seeded database, cached until the schema, the data or the code that writes it changes. */
async function ensureSeed(): Promise<{ dir: string; reused: boolean }> {
  const hash = hashPaths([
    "drizzle",
    "data/seed/manifest.json",
    "scripts/db",
    "scripts/food",
    "scripts/screens/seed.ts",
    "scripts/screens/clock.ts",
    "src/domain",
    "src/server",
  ]);
  const dir = path.join(workDir, `seed-${hash}`);
  if (existsSync(path.join(dir, "fixtures.json")) && !args.reseed) return { dir, reused: true };
  for (const name of readdirSync(workDir)) {
    if (name.startsWith("seed-")) rmSync(path.join(workDir, name), { recursive: true, force: true });
  }
  const tmp = `${dir}.tmp`;
  mkdirSync(tmp, { recursive: true });
  await run(
    [
      "--import",
      "tsx",
      "--require",
      "./scripts/server-only-stub.cjs",
      "scripts/screens/seed.ts",
      path.join(tmp, "pglite"),
      path.join(tmp, "fixtures.json"),
    ],
    isolatedEnv(path.join(tmp, "pglite"), clockEnv),
    "seeding",
  );
  rmSync(path.join(tmp, "pglite.lock"), { force: true });
  renameSync(tmp, dir);
  return { dir, reused: false };
}

interface Job {
  state: ScreenState;
  device: Device;
  theme: (typeof THEMES)[number];
}

function createContexts(browser: Browser, baseURL: string, fixtures: Fixtures) {
  const cache = new Map<string, Promise<BrowserContext>>();
  return (user: PersonaKey | undefined, device: Device, theme: Job["theme"]) => {
    const key = `${user ?? "anonymous"}/${device}/${theme}`;
    let context = cache.get(key);
    if (!context) {
      context = (async () => {
        const created = await browser.newContext({
          ...VIEWPORTS[device],
          baseURL,
          deviceScaleFactor: Number(args.scale) || 1,
          colorScheme: theme,
          reducedMotion: "reduce",
          locale: "de-DE",
          timezoneId: SCREENS_TIMEZONE,
          bypassCSP: true, // lets Playwright inject its caret and animation styles
        });
        await created.clock.setFixedTime(new Date(SCREENS_NOW));
        if (user) {
          await created.addCookies([
            {
              ...fixtures.personas[user].cookie,
              domain: "localhost",
              path: "/",
              httpOnly: true,
              sameSite: "Lax",
            },
          ]);
        }
        return created;
      })();
      cache.set(key, context);
    }
    return context;
  };
}

/**
 * A full-page capture leaves fixed bars where the first screen ended, in the middle of the image.
 * Growing the viewport to the page height first puts the tab bar and sidebar where they belong.
 * The width stays, so content that overflows sideways still shows.
 */
async function fitViewportToPage(page: Page): Promise<void> {
  const viewport = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > viewport.height) await page.setViewportSize({ width: viewport.width, height });
}

interface Result {
  /** The state could not be rendered as described. */
  problem: string | null;
  /** Rendered, but with a layout defect worth a look. */
  warning: string | null;
}

const locks = new Map<string, Promise<void>>();

/** One holder per key at a time; resolves to the function that hands it on. */
async function lock(key: string): Promise<() => void> {
  const previous = locks.get(key);
  let release!: () => void;
  locks.set(key, new Promise<void>((resolve) => (release = resolve)));
  await previous;
  return release;
}

/** Takes one screenshot. Returns problems instead of throwing, so a run goes on. */
async function capture(
  contextFor: ReturnType<typeof createContexts>,
  fixtures: Fixtures,
  { state, device, theme }: Job,
  file: string,
): Promise<Result> {
  const release = state.restore ? await lock(state.name) : null;
  const context = await contextFor(state.user, device, theme);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  let problem: string | null = null;
  let warning: string | null = null;
  try {
    const target = typeof state.path === "function" ? state.path(fixtures) : state.path;
    await state.prepare?.(page);
    await page.goto(target, { waitUntil: "networkidle" });
    const landed = new URL(page.url()).pathname;
    if (landed !== new URL(target, page.url()).pathname) problem = `redirected to ${landed}`;
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await state.act?.(page);
    if (!state.isError && (await page.getByText("Da ist etwas schiefgelaufen").isVisible())) {
      problem = "shows the error page";
    }
  } catch (err) {
    problem = (err as Error).message.split("\n").slice(0, 3).join(" ");
  }
  try {
    const fullPage = state.fullPage ?? !state.act;
    // Compared with the device width: on phones the layout viewport grows with the content.
    const excess =
      (await page.evaluate(() => document.documentElement.scrollWidth)) - VIEWPORTS[device].viewport.width;
    if (excess > 0) warning = `page scrolls sideways by ${excess}px`;
    if (fullPage) await fitViewportToPage(page);
    await page.waitForTimeout(350); // let springs, sheets and charts settle
    // A page caught while the router swaps one screen for the next shows both.
    await page.waitForFunction(() => document.querySelectorAll("main").length <= 1);
    await page.screenshot({
      path: file,
      fullPage,
      animations: "disabled",
      caret: "hide",
    });
  } catch (err) {
    problem ??= (err as Error).message;
  } finally {
    try {
      await state.restore?.(page);
    } catch (err) {
      problem ??= `not restored: ${(err as Error).message.split("\n")[0]}`;
    }
    await page.close();
    release?.();
  }
  return { problem, warning };
}

/** Removes earlier shots this run is going to replace; never touches subfolders like a baseline. */
function clearShots(selected: ScreenState[]) {
  const stale = args.only
    ? new Set(
        selected.flatMap((s) =>
          Object.keys(VIEWPORTS).flatMap((d) => THEMES.map((t) => `${s.area}-${s.name}-${d}-${t}.png`)),
        ),
      )
    : null;
  for (const name of readdirSync(outDir)) {
    if (SHOT_NAME.test(name) && (!stale || stale.has(name))) rmSync(path.join(outDir, name));
  }
  if (!args.only) rmSync(sheetDir, { recursive: true, force: true });
}

async function main() {
  const prefixes = args.only
    ?.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const selected = STATES.filter(
    (s) => !prefixes || prefixes.some((p) => `${s.area}-${s.name}`.startsWith(p)),
  );
  if (args.list) return console.log(selected.map((s) => `${s.area}-${s.name}`).join("\n"));
  if (!selected.length) throw new Error(`No state matches --only ${args.only} (see --list)`);

  const started = performance.now();
  const step = (message: string) =>
    console.log(`[${((performance.now() - started) / 1000).toFixed(1)}s] ${message}`);
  mkdirSync(workDir, { recursive: true });
  mkdirSync(sheetDir, { recursive: true });

  step(`build ${await ensureBuild({ reuse: args.reuse, rebuild: args.rebuild })}`);
  const seed = await ensureSeed();
  step(`database ${seed.reused ? "reused" : "seeded"}`);

  // Every run works on its own copy, so nothing a state changes leaks into the next run.
  const runDir = path.join(workDir, `run-${process.pid}`);
  cpSync(path.join(seed.dir, "pglite"), path.join(runDir, "pglite"), { recursive: true });
  const fixtures = JSON.parse(readFileSync(path.join(seed.dir, "fixtures.json"), "utf8")) as Fixtures;
  const server = await startApp(await freePort(), isolatedEnv(path.join(runDir, "pglite"), clockEnv));
  const browser = await chromium.launch({ channel: browserChannel() });
  const cleanup = async () => {
    await browser.close().catch(() => {});
    await server.stop();
    rmSync(runDir, { recursive: true, force: true });
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void cleanup().finally(() => process.exit(130)));
  }

  try {
    clearShots(selected);
    const jobs: Job[] = selected.flatMap((state) =>
      (state.devices ?? (["mobile", "desktop"] as const)).flatMap((device) =>
        THEMES.map((theme) => ({ state, device, theme })),
      ),
    );
    step(`capturing ${jobs.length} shots of ${selected.length} states`);
    const contextFor = createContexts(browser, server.url, fixtures);
    const shots: Shot[] = [];
    const problems: string[] = [];
    const warnings: string[] = [];
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        const name = `${job.state.area}-${job.state.name}-${job.device}-${job.theme}`;
        const file = path.join(outDir, `${name}.png`);
        const { problem, warning } = await capture(contextFor, fixtures, job, file);
        if (problem) problems.push(`${name}: ${problem}`);
        if (warning) warnings.push(`${name}: ${warning}`);
        if (existsSync(file)) {
          shots.push({
            area: job.state.area,
            state: job.state.name,
            device: job.device,
            theme: job.theme,
            file,
          });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Number(args.concurrency) || 5) }, worker));

    // Workers finish out of order; sheets follow the order of states.ts.
    const order = new Map(selected.map((s, i) => [`${s.area}-${s.name}`, i]));
    shots.sort((a, b) => order.get(`${a.area}-${a.state}`)! - order.get(`${b.area}-${b.state}`)!);
    step("building contact sheets");
    const sheets = await buildSheets(browser, shots, sheetDir, runDir);
    step(`done: ${shots.length} shots in ${outDir}, ${sheets.length} sheets in ${sheetDir}`);
    if (warnings.length)
      console.warn(`\n${warnings.length} layout warning(s):\n  ${warnings.sort().join("\n  ")}`);
    if (problems.length) {
      console.error(`\n${problems.length} problem(s):\n  ${problems.sort().join("\n  ")}`);
      process.exitCode = 1;
    }
  } finally {
    await cleanup();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
