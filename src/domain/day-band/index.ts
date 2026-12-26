export { BAND_WIDTH_TIERS, bandNames, segmentLabel } from "./labels";

/**
 * Geometry of the "Tagesband": one horizontal band is the calorie budget of a day, each meal is a
 * segment in order of the day, the rest is free. Pure, so the same numbers drive the large band,
 * the per-meal tracks and the week strip.
 *
 * All positions are fractions of the band width (0..1). The band spans the budget, or the eaten
 * total when that is larger, so eating past the target simply continues behind the target mark.
 */

export interface DayBandPart {
  id: string;
  label: string;
  kcal: number;
  /** Number of the meal where several bands share one key; by default the position in the band. */
  no?: number;
}

export interface DayBandInput {
  /** Meals in order of the day. Entries without energy get no segment. */
  meals: readonly DayBandPart[];
  /** Calorie target without activity; `null` or 0 means no target is set. */
  targetKcal: number | null;
  /** Activity calories that extend the budget (only if the user counts them). */
  activityKcal?: number;
  /** Narrowest a segment or the free rest may get, so tiny values stay a visible block. */
  minShare?: number;
}

export interface DayBandSegment extends DayBandPart {
  no: number;
  /** Left edge. */
  start: number;
  width: number;
  /** Share of this segment (from its left) that is still within budget: 1 = all, 0 = all over. */
  within: number;
}

export type DayBandStatus = "empty" | "under" | "full" | "over";

export interface DayBandGeometry {
  segments: DayBandSegment[];
  /** Position of the target mark, `null` without a target. */
  mark: number | null;
  /** Where the activity extension begins (the base target), `null` without activity. */
  activityStart: number | null;
  eatenKcal: number;
  /** Target plus activity, 0 without a target. */
  budgetKcal: number;
  /** The part of the budget that comes from activity. */
  activityKcal: number;
  freeKcal: number;
  overKcal: number;
  status: DayBandStatus;
}

/** About 24 px on a phone: anything thinner reads as a divider. */
const DEFAULT_MIN_SHARE = 0.07;

const positive = (n: number | null | undefined): number =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;

/** Proportional widths where every value keeps at least `min`; the large ones give up the space. */
export function distribute(values: readonly number[], min: number): number[] {
  const total = values.reduce((sum, v) => sum + v, 0);
  if (total <= 0) return values.map(() => 0);
  if (values.filter((v) => v > 0).length * min >= 1) {
    const count = values.filter((v) => v > 0).length;
    return values.map((v) => (v > 0 ? 1 / count : 0));
  }
  const pinned = new Set<number>();
  for (;;) {
    const room = 1 - pinned.size * min;
    const rest = values.reduce((sum, v, i) => (pinned.has(i) ? sum : sum + v), 0);
    const widths = values.map((v, i) => (pinned.has(i) ? min : v > 0 ? (v / rest) * room : 0));
    const small = widths.findIndex((w, i) => values[i]! > 0 && !pinned.has(i) && w < min);
    if (small === -1) return widths;
    pinned.add(small);
  }
}

/**
 * Whole numbers that add up to the rounded total (largest remainder, earlier values first on a tie).
 * Rounding each meal on its own would let a reader find "490 + 689 = 1.180". Every result stays
 * within 1 of its value; broken or negative numbers count as 0.
 */
export function roundToTotal(values: readonly number[]): number[] {
  const clean = values.map(positive);
  const result = clean.map(Math.floor);
  let spare = Math.round(clean.reduce((sum, v) => sum + v, 0)) - result.reduce((sum, v) => sum + v, 0);
  const byRemainder = clean.map((v, i) => [v - result[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of byRemainder) {
    if (spare <= 0) break;
    result[i]! += 1;
    spare -= 1;
  }
  return result;
}

export function computeDayBand({
  meals,
  targetKcal,
  activityKcal = 0,
  minShare = DEFAULT_MIN_SHARE,
}: DayBandInput): DayBandGeometry {
  // Whole kcal from here on, so that every number shown with the band adds up.
  const kcals = roundToTotal(meals.map((m) => m.kcal));
  const parts = meals.map((m, i) => ({ ...m, kcal: kcals[i]! })).filter((m) => m.kcal > 0);
  const eatenKcal = parts.reduce((sum, m) => sum + m.kcal, 0);
  const target = Math.round(positive(targetKcal));
  const activity = target ? Math.round(positive(activityKcal)) : 0;
  const budgetKcal = target + activity;
  const freeKcal = Math.max(0, budgetKcal - eatenKcal);
  const overKcal = budgetKcal ? Math.max(0, eatenKcal - budgetKcal) : 0;

  // "full" is the same window the rest of the app calls "on target".
  const status: DayBandStatus =
    eatenKcal === 0
      ? "empty"
      : overKcal > 0
        ? "over"
        : budgetKcal && eatenKcal >= budgetKcal * 0.97
          ? "full"
          : "under";

  // On a full day a few kcal of rest would only show as a stub, so the meals take the whole band.
  const restShown = status === "full" && freeKcal < budgetKcal * minShare ? 0 : freeKcal;
  const widths = distribute([...parts.map((m) => m.kcal), restShown], minShare);

  // Widths are not strictly proportional (minimum share), so kcal positions are read piecewise.
  const pieces: { fromKcal: number; kcal: number; start: number; width: number }[] = [];
  let kcalAt = 0;
  let at = 0;
  [...parts.map((m) => m.kcal), freeKcal].forEach((kcal, i) => {
    pieces.push({ fromKcal: kcalAt, kcal, start: at, width: widths[i]! });
    kcalAt += kcal;
    at += widths[i]!;
  });
  const positionOf = (kcal: number): number => {
    const piece = pieces.find((p) => p.kcal > 0 && kcal <= p.fromKcal + p.kcal);
    if (!piece) return 1;
    return Math.min(1, piece.start + ((kcal - piece.fromKcal) / piece.kcal) * piece.width);
  };

  const segments = parts.map((m, i): DayBandSegment => {
    const piece = pieces[i]!;
    const inBudget = budgetKcal ? Math.min(1, Math.max(0, (budgetKcal - piece.fromKcal) / m.kcal)) : 1;
    return {
      id: m.id,
      label: m.label,
      kcal: m.kcal,
      no: m.no ?? i + 1,
      start: piece.start,
      width: piece.width,
      within: inBudget,
    };
  });

  return {
    segments,
    mark: budgetKcal ? positionOf(budgetKcal) : null,
    activityStart: activity ? positionOf(target) : null,
    eatenKcal,
    budgetKcal,
    activityKcal: activity,
    freeKcal,
    overKcal,
    status,
  };
}
