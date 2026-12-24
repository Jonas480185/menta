import { describe, expect, it } from "vitest";

import { demoStartPage } from "./demo-page";

describe("demoStartPage", () => {
  it("shows a labelled example day and the start button, without scripts or assets", async () => {
    const response = demoStartPage("/today");
    const html = await response.text();
    expect(html).toContain("Ein Beispieltag");
    expect(html).toContain("<strong>720</strong> kcal übrig");
    expect(html).toContain('action="/api/demo?next=%2Ftoday"');
    expect(html).toContain("Demo starten");
    expect(html).not.toMatch(/<script|<link|<img|src=/);
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("says why the sign-in did not stick when cookies are missing", async () => {
    expect(await demoStartPage("/today", { cookiesMissing: true }).text()).toContain("braucht Cookies");
  });
});
