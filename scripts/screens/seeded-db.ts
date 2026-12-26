/** The fictional database behind `pnpm screens` and `pnpm media`, at the fixed screenshot time. */
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { hashPaths, isolatedEnv, run } from "../lib/app-server";
import { SCREENS_NOW, SCREENS_TIMEZONE } from "./clock";

/** Makes the seed and the server process believe it is SCREENS_NOW. */
export const clockEnv = {
  SCREENS_NOW,
  TZ: SCREENS_TIMEZONE,
  NODE_OPTIONS:
    `${process.env.NODE_OPTIONS ?? ""} --require "${path.join(__dirname, "fixed-clock.cjs")}"`.trim(),
};

/** Seeded database, cached until the schema, the data or the code that writes it changes. */
export async function ensureSeed(workDir: string, reseed = false): Promise<{ dir: string; reused: boolean }> {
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
  if (existsSync(path.join(dir, "fixtures.json")) && !reseed) return { dir, reused: true };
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
