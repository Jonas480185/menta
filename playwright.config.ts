import { defineConfig, devices } from "@playwright/test";
import { browserChannel } from "./scripts/lib/browser";

const port = Number(process.env.E2E_PORT ?? 3200);
const externalUrl = process.env.E2E_BASE_URL;

/**
 * `pnpm test:e2e` starts its own production server on a throwaway database (scripts/e2e/server.ts).
 * Set E2E_BASE_URL to test a server that is already running instead.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: externalUrl ?? `http://localhost:${port}`,
    ...devices["iPhone 13"],
    browserName: "chromium",
    channel: browserChannel(),
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
  },
  webServer: externalUrl
    ? undefined
    : {
        command: "node --import tsx scripts/e2e/server.ts",
        url: `http://localhost:${port}/api/health`,
        env: { E2E_PORT: String(port) },
        // Seeding the food database and building take a few minutes on a cold checkout.
        timeout: 600_000,
        gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
        stdout: "pipe",
      },
});
