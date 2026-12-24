import { afterEach, describe, expect, it, vi } from "vitest";
import { resetEnvCache } from "@/lib/env";
import robots from "./robots";

afterEach(() => {
  vi.unstubAllEnvs();
  resetEnvCache();
});

describe("robots.txt", () => {
  it("keeps crawlers out of the whole public demo", () => {
    vi.stubEnv("DEMO_MODE", "true");
    resetEnvCache();
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("keeps crawlers out of the API and the signed-in pages otherwise", () => {
    vi.stubEnv("DEMO_MODE", "false");
    resetEnvCache();
    const { rules } = robots();
    expect(rules).toMatchObject({ allow: "/" });
    expect((rules as { disallow: string[] }).disallow).toEqual(expect.arrayContaining(["/api/", "/today"]));
  });
});
