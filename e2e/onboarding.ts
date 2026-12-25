import type { Page } from "@playwright/test";

/** From the welcome screen to the calorie step: the wizard starts empty, so the walk answers it. */
export async function walkToCalories(page: Page): Promise<void> {
  const next = page.getByRole("button", { name: "Weiter" });
  await page.getByRole("button", { name: "Starten" }).click();
  await page.getByRole("radio", { name: /Abnehmen/ }).click();
  await next.click();
  await page.getByLabel(/^Geburtsdatum/).fill("1992-04-12");
  await page.getByRole("textbox", { name: "Größe" }).fill("174");
  await page.getByRole("textbox", { name: "Gewicht", exact: true }).fill("78");
  await next.click();
  await next.click();
  await page.getByRole("textbox", { name: "Zielgewicht" }).fill("72");
  await next.click();
}
