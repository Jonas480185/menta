/**
 * Two things only a real browser can show: that a focused list row draws an outline, and where a
 * server action leads once the session cookie is gone.
 */
import { expect, test, type Page } from "@playwright/test";

import { walkToCalories } from "./onboarding";

// Sign-ups are rate limited per address and the specs run in parallel: an address of its own keeps
// these two accounts from using up the other specs' allowance.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "192.0.2.14" } });

async function signUp(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Name").fill("E2E");
  await page
    .getByLabel("E-Mail")
    .fill(`keys-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`);
  await page.getByLabel("Passwort", { exact: true }).fill("sicheres-passwort-1");
  await page.getByRole("button", { name: /konto erstellen/i }).click();
  await page.waitForURL("**/onboarding");
  await walkToCalories(page);
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: /Los geht/ }).click();
  await page.waitForURL("**/today");
}

test("a list row shows its keyboard focus", async ({ page }) => {
  await signUp(page);
  await page.goto("/settings");
  const row = page.getByRole("link", { name: /Körperdaten und Aktivität/ });
  // Reached with the keyboard: :focus-visible does not apply to a programmatic click.
  for (let i = 0; i < 30; i++) {
    if (await row.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(row).toBeFocused();
  await expect(row).toHaveCSS("outline-style", "solid");
  await expect(row).toHaveCSS("outline-width", "2px");
});

test("an action without a session leads to the login with a notice and back", async ({ page }) => {
  await signUp(page);
  await page.goto("/activity");
  await expect(page.getByRole("button", { name: /^250/ })).toBeVisible();
  // What signing out in another tab leaves behind.
  await page.context().clearCookies();
  await page.getByRole("button", { name: /^250/ }).click();
  await page.waitForURL(/\/login\?/);
  await expect(page.getByText("Deine Sitzung ist abgelaufen")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe("/activity");
  await expect(page.getByText("Verbindung fehlgeschlagen")).toHaveCount(0);
});
