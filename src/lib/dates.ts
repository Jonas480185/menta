/** Dates are exchanged as ISO calendar strings "YYYY-MM-DD" (the user's local day). */
export type IsoDate = string;

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's calendar date in the given IANA timezone. */
export function todayInTimezone(timezone: string, now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Whether the string names a day that exists (the format alone lets "2026-02-31" through). */
export function isIsoDate(value: string): boolean {
  // The year limit keeps neighbouring days and weeks expressible in the same format.
  if (!ISO_DATE_RE.test(value) || value < "1900" || value > "2201") return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Current hour (0-23) in the given timezone. Read from the date parts: a formatted German hour
 * is "8 Uhr", which Number() turns into NaN.
 */
export function hourInTimezone(timezone: string, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("de-DE", {
    timeZone: timezone,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")?.value);
}

/** Adds days to an ISO date without timezone drift. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ISO weekday 1 (Mon) … 7 (Sun). */
export function isoWeekday(date: IsoDate): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Inclusive list of ISO dates from `from` to `to`. */
export function dateRange(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
