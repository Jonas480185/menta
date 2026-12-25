import { KCAL_PER_KG_BODY_WEIGHT } from "@/domain/calories/constants";
import { daysBetween, normalizeSamples, type WeightSample } from "@/domain/weight/trend";
import { addDays, type IsoDate } from "@/lib/dates";
import { ENERGY_BALANCE } from "./constants";
import { robustLine, tQuantile90 } from "./regression";

/** Logged energy of one day. Days without any entry are simply absent. */
export interface IntakeDay {
  date: IsoDate;
  kcal: number;
}

export interface EnergyInput {
  today: IsoDate;
  intake: readonly IntakeDay[];
  weights: readonly WeightSample[];
}

/** One thing that still has to happen before an estimate can be given. */
export type MissingData =
  | { kind: "usable_days"; have: number; need: number }
  /** Share (0-1) of the observed days that have a usable diary. */
  | { kind: "coverage"; have: number; need: number; observedDays: number }
  | { kind: "weigh_ins"; have: number; need: number }
  | { kind: "weigh_in_span"; haveDays: number; needDays: number }
  | { kind: "recent_weigh_in"; lastDate: IsoDate | null; maxAgeDays: number };

export interface ObservedData {
  /** First day of the observed window, null without any usable day. */
  from: IsoDate | null;
  /** Last day of intake considered: yesterday. */
  to: IsoDate;
  usableDays: number;
  /** Days with entries that were left out as unfinished. */
  incompleteDates: IsoDate[];
  weighIns: number;
}

export type ExpenditureEstimate =
  | (ObservedData & { status: "insufficient"; missing: MissingData[] })
  /** The data is complete enough but the result cannot be a human being's expenditure. */
  | (ObservedData & { status: "implausible"; expenditureKcal: number })
  | (ObservedData & {
      status: "ok";
      from: IsoDate;
      /** Estimated mean daily energy expenditure over the window, unrounded. */
      expenditureKcal: number;
      /** 90 % range around it. */
      lowKcal: number;
      highKcal: number;
      meanIntakeKcal: number;
      /** Weight trend of the window; negative = losing. */
      weeklyChangeKg: number;
    });

/**
 * Splits logged days into usable and clearly unfinished ones. A day is unfinished when it has
 * less than 600 kcal, or less than half of the person's median logged day.
 */
export function splitIncompleteDays(days: readonly IntakeDay[]): {
  usable: IntakeDay[];
  incomplete: IntakeDay[];
} {
  const sorted = days.map((d) => d.kcal).sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const median =
    sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const threshold = Math.max(
    ENERGY_BALANCE.incompleteDayAbsoluteKcal,
    median * ENERGY_BALANCE.incompleteDayShareOfMedian,
  );
  return {
    usable: days.filter((d) => d.kcal >= threshold),
    incomplete: days.filter((d) => d.kcal < threshold),
  };
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Daily energy expenditure = mean logged intake − energy stored per day (weight trend × 7700).
 *
 * Today's food is left out because the day is still running; today's weigh-in counts, since it
 * reflects what happened up to yesterday. Intake and weight cover the same window: the longest
 * one (≤ 42 days) that starts on a logged day and is mostly filled.
 */
export function estimateExpenditure(input: EnergyInput): ExpenditureEstimate {
  const { today } = input;
  const yesterday = addDays(today, -1);
  const earliest = addDays(today, -ENERGY_BALANCE.maxWindowDays);

  const logged = input.intake
    .filter((d) => d.date >= earliest && d.date < today && Number.isFinite(d.kcal))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const { usable, incomplete } = splitIncompleteDays(logged);

  const coverageFrom = (start: IsoDate, count: number) => count / daysBetween(start, today);
  // Old, patchy stretches are cut off rather than allowed to block a well-kept recent one.
  const start =
    usable.find((d, i) => {
      const count = usable.length - i;
      return (
        count >= ENERGY_BALANCE.minUsableDays && coverageFrom(d.date, count) >= ENERGY_BALANCE.minCoverage
      );
    })?.date ??
    usable[0]?.date ??
    null;

  const days = start ? usable.filter((d) => d.date >= start) : [];
  const weights = normalizeSamples(input.weights).filter(
    (w) => w.date >= (start ?? earliest) && w.date <= today,
  );
  const observed: ObservedData = {
    from: start,
    to: yesterday,
    usableDays: days.length,
    incompleteDates: incomplete.filter((d) => !start || d.date >= start).map((d) => d.date),
    weighIns: weights.length,
  };

  const missing: MissingData[] = [];
  if (days.length < ENERGY_BALANCE.minUsableDays) {
    missing.push({ kind: "usable_days", have: days.length, need: ENERGY_BALANCE.minUsableDays });
  }
  if (start && coverageFrom(start, days.length) < ENERGY_BALANCE.minCoverage) {
    missing.push({
      kind: "coverage",
      have: coverageFrom(start, days.length),
      need: ENERGY_BALANCE.minCoverage,
      observedDays: daysBetween(start, today),
    });
  }
  if (weights.length < ENERGY_BALANCE.minWeighIns) {
    missing.push({ kind: "weigh_ins", have: weights.length, need: ENERGY_BALANCE.minWeighIns });
  }
  const span = weights.length ? daysBetween(weights[0].date, weights[weights.length - 1].date) : 0;
  if (span < ENERGY_BALANCE.minWeighInSpanDays) {
    missing.push({ kind: "weigh_in_span", haveDays: span, needDays: ENERGY_BALANCE.minWeighInSpanDays });
  }
  const lastDate = weights.at(-1)?.date ?? null;
  if (!lastDate || daysBetween(lastDate, today) > ENERGY_BALANCE.maxWeighInAgeDays) {
    missing.push({ kind: "recent_weigh_in", lastDate, maxAgeDays: ENERGY_BALANCE.maxWeighInAgeDays });
  }

  const fit = missing.length
    ? null
    : robustLine(weights.map((w) => ({ x: daysBetween(weights[0].date, w.date), y: w.weightKg })));
  if (!start || !fit) return { ...observed, status: "insufficient", missing };

  const kcal = days.map((d) => d.kcal);
  const meanIntakeKcal = mean(kcal);
  const storedKcal = fit.slope * KCAL_PER_KG_BODY_WEIGHT;
  const expenditureKcal = meanIntakeKcal - storedKcal;
  if (
    expenditureKcal < ENERGY_BALANCE.plausibleKcal.min ||
    expenditureKcal > ENERGY_BALANCE.plausibleKcal.max
  ) {
    return { ...observed, status: "implausible", expenditureKcal };
  }

  // Three independent sources of doubt, added in quadrature.
  const trendSe = fit.slopeSe * KCAL_PER_KG_BODY_WEIGHT;
  // Unlogged days: the logged ones are a sample of the window (finite population correction).
  const variance = kcal.reduce((a, v) => a + (v - meanIntakeKcal) ** 2, 0) / (kcal.length - 1);
  const unobservedShare = Math.max(0, 1 - kcal.length / daysBetween(start, today));
  const intakeSe = Math.sqrt((variance / kcal.length) * unobservedShare);
  const densitySe = Math.abs(storedKcal) * ENERGY_BALANCE.energyDensityUncertainty;
  const halfWidth = Math.max(
    ENERGY_BALANCE.minHalfWidthKcal,
    tQuantile90(fit.df) * Math.hypot(trendSe, intakeSe, densitySe),
  );

  return {
    ...observed,
    status: "ok",
    from: start,
    expenditureKcal,
    lowKcal: expenditureKcal - halfWidth,
    highKcal: expenditureKcal + halfWidth,
    meanIntakeKcal,
    weeklyChangeKg: fit.slope * 7,
  };
}
