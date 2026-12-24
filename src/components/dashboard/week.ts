import { addDays, isoWeekday, type IsoDate } from "@/lib/dates";

export interface WeekDay {
  date: IsoDate;
  /** Consumed kcal (0 when nothing logged). */
  kcal: number;
  /** Budget of the day (target snapshot plus counted activity), null if unknown. */
  target: number | null;
  logged: boolean;
}

/** Monday of the ISO week containing `date`. */
export function weekStart(date: IsoDate): IsoDate {
  return addDays(date, -(isoWeekday(date) - 1));
}

/**
 * The seven days (Mon-Sun) around `date`, merged with logged-day rows. Days without a row are
 * "not logged"; their target falls back to `fallbackTarget` (e.g. today's live target). Counted
 * activity extends the target of its day, as it extends the band.
 */
export function buildWeek(
  date: IsoDate,
  rows: readonly { date: IsoDate; kcal: number; target: number | null }[],
  fallbackTarget: number | null,
  activityByDate: Readonly<Record<IsoDate, number>> = {},
): WeekDay[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const start = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    const row = byDate.get(d);
    const target = row?.target ?? fallbackTarget;
    return {
      date: d,
      kcal: row?.kcal ?? 0,
      target: target === null ? null : target + (activityByDate[d] ?? 0),
      logged: !!row,
    };
  });
}
