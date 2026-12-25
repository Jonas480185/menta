import { addDays, dateRange, isoWeekday, type IsoDate } from "@/lib/dates";
import { MIN_DAYS, rankFindings } from "./findings";
import type {
  ReviewAverages,
  ReviewDay,
  ReviewDayState,
  ReviewEntryInput,
  ReviewFood,
  ReviewProtein,
  ReviewTargetAverages,
  ReviewWeekendPattern,
  ReviewWeight,
  WeeklyReview,
  WeeklyReviewInput,
} from "./types";

export const TOP_FOODS_LIMIT = 5;

/** Monday of the week `date` belongs to. */
export function weekStartOf(date: IsoDate): IsoDate {
  return addDays(date, 1 - isoWeekday(date));
}

const mean = <T>(list: readonly T[], pick: (item: T) => number) =>
  list.reduce((sum, item) => sum + pick(item), 0) / list.length;

function buildDay(date: IsoDate, entries: readonly ReviewEntryInput[], input: WeeklyReviewInput): ReviewDay {
  const sum = (pick: (e: ReviewEntryInput) => number) => entries.reduce((s, e) => s + pick(e), 0);
  const target = input.targets.get(date) ?? null;
  const activityKcal = input.activityKcal.get(date) ?? 0;
  const proteinG = sum((e) => e.proteinG);
  const state: ReviewDayState =
    date > input.today
      ? "future"
      : date === input.today
        ? "running"
        : entries.length > 0
          ? "logged"
          : "empty";

  const byMeal = new Map<string, number>();
  for (const e of entries) byMeal.set(e.mealId, (byMeal.get(e.mealId) ?? 0) + e.kcal);

  return {
    date,
    state,
    entryCount: entries.length,
    kcal: sum((e) => e.kcal),
    proteinG,
    carbsG: sum((e) => e.carbsG),
    fatG: sum((e) => e.fatG),
    targetKcal: target?.calories ?? null,
    activityKcal,
    budgetKcal: target ? target.calories + activityKcal : null,
    proteinTargetG: target?.proteinG ?? null,
    proteinHit: !!target && target.proteinG > 0 && proteinG >= target.proteinG,
    meals: input.meals.flatMap((m) => {
      const kcal = byMeal.get(m.id);
      return kcal === undefined ? [] : [{ mealId: m.id, name: m.name, kcal }];
    }),
  };
}

function averagesOf(days: readonly ReviewDay[]): ReviewAverages | null {
  if (days.length === 0) return null;
  return {
    days: days.length,
    kcal: mean(days, (d) => d.kcal),
    proteinG: mean(days, (d) => d.proteinG),
    carbsG: mean(days, (d) => d.carbsG),
    fatG: mean(days, (d) => d.fatG),
  };
}

function targetAveragesOf(days: readonly ReviewDay[]): ReviewTargetAverages | null {
  const withTarget = days.filter((d) => d.budgetKcal !== null);
  if (withTarget.length === 0) return null;
  const kcal = mean(withTarget, (d) => d.kcal);
  const budgetKcal = mean(withTarget, (d) => d.budgetKcal ?? 0);
  return { days: withTarget.length, kcal, budgetKcal, deltaKcal: kcal - budgetKcal };
}

function proteinOf(days: readonly ReviewDay[]): ReviewProtein | null {
  const withTarget = days.filter((d) => (d.proteinTargetG ?? 0) > 0);
  if (withTarget.length === 0) return null;
  return {
    hitDays: withTarget.filter((d) => d.proteinHit).length,
    days: withTarget.length,
    avgG: mean(withTarget, (d) => d.proteinG),
    avgTargetG: mean(withTarget, (d) => d.proteinTargetG ?? 0),
  };
}

function foodsOf(entries: readonly ReviewEntryInput[]): ReviewFood[] {
  const byKey = new Map<string, ReviewFood>();
  let kcal = 0;
  let proteinG = 0;
  for (const e of entries) {
    kcal += e.kcal;
    proteinG += e.proteinG;
    // Entries keep their name when the food is deleted, so the name is the fallback identity.
    const key = e.foodId ?? `${e.foodName}|${e.brandName ?? ""}`;
    const food = byKey.get(key) ?? {
      key,
      foodId: e.foodId,
      name: e.foodName,
      brandName: e.brandName,
      count: 0,
      kcal: 0,
      proteinG: 0,
      kcalShare: 0,
      proteinShare: 0,
    };
    food.count += 1;
    food.kcal += e.kcal;
    food.proteinG += e.proteinG;
    byKey.set(key, food);
  }
  return [...byKey.values()].map((f) => ({
    ...f,
    kcalShare: kcal > 0 ? f.kcal / kcal : 0,
    proteinShare: proteinG > 0 ? f.proteinG / proteinG : 0,
  }));
}

function topBy(foods: readonly ReviewFood[], pick: (f: ReviewFood) => number): ReviewFood[] {
  return foods
    .filter((f) => pick(f) > 0)
    .sort((a, b) => pick(b) - pick(a) || a.name.localeCompare(b.name, "de"))
    .slice(0, TOP_FOODS_LIMIT);
}

function patternOf(days: readonly ReviewDay[]): ReviewWeekendPattern | null {
  const weekday = averagesOf(days.filter((d) => isoWeekday(d.date) <= 5));
  const weekend = averagesOf(days.filter((d) => isoWeekday(d.date) > 5));
  if (!weekday || !weekend) return null;
  return { weekday, weekend, diffKcal: weekend.kcal - weekday.kcal };
}

/**
 * Trend change between the day before a span and its last day. Needs a weigh-in inside the span and
 * one before it, otherwise the "change" would only be the carried-forward or freshly seeded value.
 */
function trendChange(input: WeeklyReviewInput, from: IsoDate, to: IsoDate) {
  const before = addDays(from, -1);
  const weighIns = input.weight.filter((p) => p.weighed && p.date >= from && p.date <= to).length;
  if (weighIns === 0 || !input.weight.some((p) => p.weighed && p.date <= before)) return null;
  const startKg = input.weight.find((p) => p.date === before)?.trend;
  const endKg = input.weight.find((p) => p.date === to)?.trend;
  if (startKg == null || endKg == null) return null;
  return { startKg, endKg, changeKg: endKg - startKg, weighIns };
}

function weightOf(input: WeeklyReviewInput, weekEnd: IsoDate): ReviewWeight | null {
  const to = input.today < weekEnd ? input.today : weekEnd;
  if (to < input.weekStart) return null;
  const current = trendChange(input, input.weekStart, to);
  if (!current) return null;
  const previous = trendChange(input, addDays(input.weekStart, -7), addDays(to, -7));
  return { ...current, previousChangeKg: previous?.changeKg ?? null };
}

/**
 * Builds the review of one Monday-to-Sunday week. Averages and comparisons only use finished days
 * with entries: today is still incomplete and would drag every average down.
 */
export function buildWeeklyReview(input: WeeklyReviewInput): WeeklyReview {
  const { weekStart, today } = input;
  const weekEnd = addDays(weekStart, 6);
  const byDate = new Map<IsoDate, ReviewEntryInput[]>();
  for (const e of input.entries) {
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  const toDay = (date: IsoDate) => buildDay(date, byDate.get(date) ?? [], input);
  const days = dateRange(weekStart, weekEnd).map(toDay);

  const elapsedDays = days.filter((d) => d.date < today).length;
  const logged = days.filter((d) => d.state === "logged");
  const averages = averagesOf(logged);

  let comparison: WeeklyReview["comparison"] = null;
  if (elapsedDays > 0) {
    const from = addDays(weekStart, -7);
    const to = addDays(from, elapsedDays - 1);
    const previousDays = dateRange(from, to)
      .map(toDay)
      .filter((d) => d.state === "logged");
    const previous = averagesOf(previousDays);
    comparison = {
      from,
      to,
      previous,
      previousProtein: proteinOf(previousDays),
      delta:
        averages && previous
          ? {
              kcal: averages.kcal - previous.kcal,
              proteinG: averages.proteinG - previous.proteinG,
              carbsG: averages.carbsG - previous.carbsG,
              fatG: averages.fatG - previous.fatG,
            }
          : null,
    };
  }

  const mealSplit = input.meals.flatMap((m) => {
    const total = logged.reduce((s, d) => s + (d.meals.find((x) => x.mealId === m.id)?.kcal ?? 0), 0);
    if (!averages || total <= 0) return [];
    const kcal = total / logged.length;
    return [{ mealId: m.id, name: m.name, kcal, share: kcal / averages.kcal }];
  });

  // The same finished days as the averages above them, so the shares add up.
  const foods = foodsOf(
    input.entries.filter((e) => e.date >= weekStart && e.date <= weekEnd && e.date < today),
  );
  const facts = {
    elapsedDays,
    loggedDays: logged.length,
    averages,
    target: targetAveragesOf(logged),
    protein: proteinOf(logged),
    comparison,
    pattern: patternOf(logged),
    weight: weightOf(input, weekEnd),
    topByProtein: topBy(foods, (f) => f.proteinG),
  };
  const findings = rankFindings(facts);

  return {
    ...facts,
    weekStart,
    weekEnd,
    isRunning: today >= weekStart && today <= weekEnd,
    days,
    mealSplit,
    mealKey: input.meals
      .filter((m) => days.some((d) => d.meals.some((x) => x.mealId === m.id)))
      .map((m) => ({ mealId: m.id, name: m.name })),
    topByKcal: topBy(foods, (f) => f.kcal),
    findings,
    findingsNote:
      findings.length > 0
        ? null
        : logged.length < MIN_DAYS
          ? `Für Befunde braucht es mindestens ${MIN_DAYS} abgeschlossene Tage mit Einträgen.`
          : "Diese Woche sticht nichts besonders heraus.",
  };
}
