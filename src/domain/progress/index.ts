/** Numbers behind the progress screens: averages, chart buckets and day bars on a shared scale. */
import { addDays, dateRange, isoWeekday, type IsoDate } from "@/lib/dates";

export interface IntakeTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** A finished day with at least one diary entry. */
export interface IntakeDayTotals {
  date: IsoDate;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Budget of the day (target plus counted activity); null without a goal. */
  target: IntakeTargets | null;
}

export interface IntakeSummary {
  days: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** Average target over the days that have one. */
  target: IntakeTargets | null;
  targetDays: number;
  /** Days within ±10 % of their calorie budget. */
  nearDays: number;
  proteinHitDays: number;
}

export const NEAR_TARGET_SHARE = 0.1;

const mean = <T>(list: readonly T[], pick: (item: T) => number) =>
  list.length ? list.reduce((sum, item) => sum + pick(item), 0) / list.length : 0;

export function summarizeIntake(days: readonly IntakeDayTotals[]): IntakeSummary {
  const withTarget = days.flatMap((d) => (d.target ? [{ ...d, target: d.target }] : []));
  return {
    days: days.length,
    kcal: mean(days, (d) => d.kcal),
    proteinG: mean(days, (d) => d.proteinG),
    carbsG: mean(days, (d) => d.carbsG),
    fatG: mean(days, (d) => d.fatG),
    target: withTarget.length
      ? {
          kcal: mean(withTarget, (d) => d.target.kcal),
          proteinG: mean(withTarget, (d) => d.target.proteinG),
          carbsG: mean(withTarget, (d) => d.target.carbsG),
          fatG: mean(withTarget, (d) => d.target.fatG),
        }
      : null,
    targetDays: withTarget.length,
    nearDays: withTarget.filter((d) => Math.abs(d.kcal - d.target.kcal) <= d.target.kcal * NEAR_TARGET_SHARE)
      .length,
    proteinHitDays: withTarget.filter((d) => d.target.proteinG > 0 && d.proteinG >= d.target.proteinG).length,
  };
}

export type BucketSize = "day" | "week" | "month";

/** One bar of the history chart: a day, or the average logged day of a week or month. */
export interface IntakeBucket {
  from: IsoDate;
  to: IsoDate;
  loggedDays: number;
  /** Averages over the logged days; null when nothing was logged. */
  kcal: number | null;
  proteinG: number | null;
  targetKcal: number | null;
  targetProteinG: number | null;
}

const startOfBucket = (date: IsoDate, size: BucketSize): IsoDate =>
  size === "day" ? date : size === "week" ? addDays(date, 1 - isoWeekday(date)) : `${date.slice(0, 7)}-01`;

/** Buckets covering [from, to], clipped to that span. */
export function bucketIntake(
  days: readonly IntakeDayTotals[],
  from: IsoDate,
  to: IsoDate,
  size: BucketSize,
): IntakeBucket[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const groups = new Map<IsoDate, IsoDate[]>();
  for (const date of dateRange(from, to)) {
    const key = startOfBucket(date, size);
    const group = groups.get(key);
    if (group) group.push(date);
    else groups.set(key, [date]);
  }
  return [...groups.values()].map((dates) => {
    const logged = dates.flatMap((date) => byDate.get(date) ?? []);
    const summary = summarizeIntake(logged);
    return {
      from: dates[0]!,
      to: dates.at(-1)!,
      loggedDays: logged.length,
      kcal: logged.length ? summary.kcal : null,
      proteinG: logged.length ? summary.proteinG : null,
      targetKcal: summary.target?.kcal ?? null,
      targetProteinG: summary.target?.proteinG ?? null,
    };
  });
}

export interface ScaledSegment {
  id: string;
  /** Position and width as shares of the common scale. */
  start: number;
  width: number;
  /** Share of this segment (from its left) that is within budget. */
  within: number;
}

/**
 * The band of one day drawn on a scale shared with other days, so their lengths compare.
 * `mark` is the budget, null without one.
 */
export function scaleDayBar(
  meals: readonly { id: string; kcal: number }[],
  budgetKcal: number | null,
  scaleKcal: number,
): { segments: ScaledSegment[]; mark: number | null } {
  const scale = scaleKcal > 0 ? scaleKcal : 1;
  let at = 0;
  const segments = meals
    .filter((m) => m.kcal > 0)
    .map((m) => {
      const within = budgetKcal ? Math.min(1, Math.max(0, (budgetKcal - at) / m.kcal)) : 1;
      const segment = { id: m.id, start: at / scale, width: m.kcal / scale, within };
      at += m.kcal;
      return segment;
    });
  return { segments, mark: budgetKcal ? budgetKcal / scale : null };
}
