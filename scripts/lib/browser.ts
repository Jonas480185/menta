/**
 * Which Chromium to drive. Locally the installed Google Chrome is used, so nothing has to be
 * downloaded; CI sets PLAYWRIGHT_CHANNEL=chromium for the browser from `playwright install`.
 */
export function browserChannel(): string | undefined {
  const channel = process.env.PLAYWRIGHT_CHANNEL || "chrome";
  return channel === "chromium" ? undefined : channel;
}
