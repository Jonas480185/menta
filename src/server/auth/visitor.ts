/**
 * Who is asking for a demo session. Every session costs a database write, so only a person opening
 * a page in a browser gets one automatically; everybody else is offered a button.
 */

const CRAWLER_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|lighthouse|pingdom|monitor/i;

export function isCrawler(userAgent: string | null): boolean {
  return !userAgent || CRAWLER_RE.test(userAgent);
}

/** True for a top-level page load in a current browser (scripts and uptime checks send no fetch metadata). */
export function isBrowserNavigation(headers: Headers): boolean {
  return (
    headers.get("sec-fetch-mode") === "navigate" &&
    headers.get("sec-fetch-dest") === "document" &&
    !isCrawler(headers.get("user-agent"))
  );
}
