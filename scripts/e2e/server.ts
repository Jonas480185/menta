/**
 * Web server of the end-to-end tests (see playwright.config.ts): a production build on a fresh,
 * temporary database that only contains the public food data. Removed again on exit.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ensureBuild, isolatedEnv, run, startApp, type AppServer } from "../lib/app-server";

const port = Number(process.env.E2E_PORT ?? 3200);
const tmp = mkdtempSync(path.join(tmpdir(), "menta-e2e-"));
const env = isolatedEnv(path.join(tmp, "pglite"));
let server: AppServer | undefined;

async function shutdown(code: number) {
  await server?.stop();
  rmSync(tmp, { recursive: true, force: true });
  process.exit(code);
}
process.once("SIGTERM", () => void shutdown(0));
process.once("SIGINT", () => void shutdown(0));

async function main() {
  await run(
    [
      "--import",
      "tsx",
      "--require",
      "./scripts/server-only-stub.cjs",
      "scripts/db/seed.ts",
      "--only=extensions,foods",
    ],
    env,
    "seeding the food database",
  );
  await ensureBuild();
  server = await startApp(port, env);
  server.process.once("exit", () => void shutdown(1));
}

main().catch((err: unknown) => {
  console.error(err);
  void shutdown(1);
});
