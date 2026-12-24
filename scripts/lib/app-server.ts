/**
 * Builds and starts the production app against a throwaway PGlite directory.
 * Shared by the screenshot tool and the end-to-end tests, so both exercise the same build
 * (no dev overlay, no on-demand compilation) without ever touching `.data/pglite`.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

export const ROOT = path.resolve(__dirname, "../..");
const NEXT_BIN = path.join(ROOT, "node_modules/next/dist/bin/next");
const STAMP = path.join(ROOT, ".next/app-fingerprint");

/** Signs the fictional sessions of local runs. Never used by a deployment. */
export const LOCAL_AUTH_SECRET = "local-screens-secret-not-used-in-any-deployment";

/**
 * Environment that isolates a run from the developer's `.env`: variables that are already set
 * (even to "") win over dotenv files, so no real database or external API can be reached.
 */
export function isolatedEnv(dataDir: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DATABASE_URL: "",
    POSTGRES_URL: "",
    DATABASE_SSL_CA: "",
    PGLITE_DATA_DIR: dataDir,
    BETTER_AUTH_SECRET: LOCAL_AUTH_SECRET,
    BETTER_AUTH_URL: "",
    DEMO_MODE: "false",
    FOOD_EXTERNAL_PROVIDERS_ENABLED: "false",
    LOG_LEVEL: "error",
    NEXT_TELEMETRY_DISABLED: "1",
    ...extra,
  };
}

/** Content hash of files and directories (tests excluded), relative to the repo root. */
export function hashPaths(paths: string[]): string {
  const hash = createHash("sha256");
  const visit = (rel: string) => {
    const abs = path.join(ROOT, rel);
    if (!existsSync(abs)) return;
    if (statSync(abs).isDirectory()) {
      for (const name of readdirSync(abs).sort()) visit(path.join(rel, name));
    } else if (!/\.test\.tsx?$|\.DS_Store$/.test(rel)) {
      hash.update(rel).update(readFileSync(abs));
    }
  };
  paths.forEach(visit);
  return hash.digest("hex").slice(0, 16);
}

export function run(args: string[], env: NodeJS.ProcessEnv, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${label} failed (exit ${code}):\n${output.slice(-6000)}`)),
    );
  });
}

/**
 * `next build`, skipped when `.next` already was built from the current sources.
 * `reuse` keeps any existing build (also a stale one), `rebuild` always builds.
 */
export async function ensureBuild(
  opts: { reuse?: boolean; rebuild?: boolean } = {},
): Promise<"built" | "reused"> {
  const fingerprint = hashPaths([
    "src",
    "public",
    "next.config.ts",
    "postcss.config.mjs",
    "tsconfig.json",
    "package.json",
    "pnpm-lock.yaml",
  ]);
  const built = existsSync(path.join(ROOT, ".next/BUILD_ID"));
  if (built && !opts.rebuild) {
    if (opts.reuse) return "reused";
    if (existsSync(STAMP) && readFileSync(STAMP, "utf8") === fingerprint) return "reused";
  }
  // The build never opens the database; the data dir only has to point away from .data/.
  await run([NEXT_BIN, "build"], isolatedEnv("memory://"), "next build");
  writeFileSync(STAMP, fingerprint);
  return "built";
}

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

export interface AppServer {
  url: string;
  process: ChildProcess;
  /** Server output so far, for error reports. */
  output(): string;
  stop(): Promise<void>;
}

export async function startApp(port: number, env: NodeJS.ProcessEnv): Promise<AppServer> {
  const url = `http://localhost:${port}`;
  const child = spawn(process.execPath, [NEXT_BIN, "start", "--port", String(port)], {
    cwd: ROOT,
    // With the origin given, better-auth uses plain cookie names on http instead of `__Secure-` ones.
    env: { ...env, NODE_ENV: "production", BETTER_AUTH_URL: url },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const keep = (chunk: Buffer) => (log = (log + chunk).slice(-20_000));
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);

  const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGTERM");
    const force = setTimeout(() => child.kill("SIGKILL"), 5000);
    await exited;
    clearTimeout(force);
  };

  const deadline = performance.now() + 180_000;
  while (performance.now() < deadline && child.exitCode === null) {
    // The health check also opens the database, so the first screenshot does not pay for it.
    const ok = await fetch(`${url}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok) return { url, process: child, output: () => log, stop };
    await new Promise((r) => setTimeout(r, 250));
  }
  await stop();
  throw new Error(`next start did not become healthy on ${url}:\n${log}`);
}
