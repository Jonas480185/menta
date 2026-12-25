import type { DailyTargets } from "@/domain/nutrition";
import type { IsoDate } from "@/lib/dates";

export interface ReviewEntryInput {
  date: IsoDate;
  mealId: string;
  foodId: string | null;
  foodName: string;
  brandName: string | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface ReviewMealSlot {
  id: string;
  name: string;
}

/** Trend value per calendar day plus whether a weigh-in exists on that day. */
export interface ReviewWeightPoint {
  date: IsoDate;
  trend: number | null;
  weighed: boolean;
}

export interface WeeklyReviewInput {
  /** Monday of the reviewed week. */
  weekStart: IsoDate;
  today: IsoDate;
  /** Meal slots in the order of the day. */
  meals: ReviewMealSlot[];
  /** Entries of the reviewed week and the week before. */
  entries: ReviewEntryInput[];
  targets: ReadonlyMap<IsoDate, DailyTargets | null>;
  /** Activity kcal counted towards the budget, only for days that have any. */
  activityKcal: ReadonlyMap<IsoDate, number>;
  weight: ReviewWeightPoint[];
}

/**
 * - logged: has entries and the day is over
 * - running: today, with or without entries (never part of averages)
 * - empty: a past day without entries
 * - future: not there yet
 */
export type ReviewDayState = "logged" | "running" | "empty" | "future";

export interface ReviewMealShare {
  mealId: string;
  name: string;
  kcal: number;
}

export interface ReviewDay {
  date: IsoDate;
  state: ReviewDayState;
  entryCount: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** null without a goal profile. */
  targetKcal: number | null;
  activityKcal: number;
  /** targetKcal + activityKcal, the mark of the day band. */
  budgetKcal: number | null;
  proteinTargetG: number | null;
  proteinHit: boolean;
  /** Only meals with entries, in the order of the day. */
  meals: ReviewMealShare[];
}

export interface ReviewAverages {
  /** Number of finished days with entries the averages are based on. */
  days: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface ReviewTargetAverages {
  /** Finished, logged days that also have a target. */
  days: number;
  kcal: number;
  budgetKcal: number;
  /** kcal − budget, negative = below the target. */
  deltaKcal: number;
}

export interface ReviewProtein {
  hitDays: number;
  days: number;
  avgG: number;
  avgTargetG: number;
}

export interface ReviewComparison {
  /** Same weekdays of the week before as are over in the reviewed week. */
  from: IsoDate;
  to: IsoDate;
  previous: ReviewAverages | null;
  previousProtein: ReviewProtein | null;
  /** current − previous, null unless both sides have data. */
  delta: { kcal: number; proteinG: number; carbsG: number; fatG: number } | null;
}

export interface ReviewWeight {
  startKg: number;
  endKg: number;
  changeKg: number;
  weighIns: number;
  /** Trend change over the same number of days one week earlier. */
  previousChangeKg: number | null;
}

export interface ReviewFood {
  key: string;
  foodId: string | null;
  name: string;
  brandName: string | null;
  count: number;
  kcal: number;
  proteinG: number;
  /** Share of the week's total, 0-1. */
  kcalShare: number;
  proteinShare: number;
}

export interface ReviewWeekendPattern {
  /** Monday to Friday. */
  weekday: ReviewAverages;
  /** Saturday and Sunday. */
  weekend: ReviewAverages;
  /** weekend − weekday. */
  diffKcal: number;
}

export type FindingTopic = "coverage" | "calories" | "protein" | "rhythm" | "weight" | "foods";

export type FindingId =
  | "coverage"
  | "calories-over"
  | "calories-under"
  | "calories-near"
  | "calories-change"
  | "protein-low"
  | "protein-reached"
  | "protein-change"
  | "weekend"
  | "weight-trend"
  | "protein-source";

export interface Finding {
  id: FindingId;
  topic: FindingTopic;
  title: string;
  text: string;
  /** The unrounded numbers the sentence is based on. */
  data: Record<string, number>;
  /** Ranking weight, higher first. */
  score: number;
}

export interface WeeklyReview {
  weekStart: IsoDate;
  weekEnd: IsoDate;
  /** The week contains today: everything below only covers the days that are over. */
  isRunning: boolean;
  elapsedDays: number;
  loggedDays: number;
  days: ReviewDay[];
  averages: ReviewAverages | null;
  target: ReviewTargetAverages | null;
  protein: ReviewProtein | null;
  comparison: ReviewComparison | null;
  /** Average kcal per meal over the logged days, with its share of the average day. */
  mealSplit: (ReviewMealShare & { share: number })[];
  /** The meals that occur in this week, in meal order: the numbering of all its bands. */
  mealKey: { mealId: string; name: string }[];
  weight: ReviewWeight | null;
  topByKcal: ReviewFood[];
  topByProtein: ReviewFood[];
  pattern: ReviewWeekendPattern | null;
  /** At most three, most relevant first. */
  findings: Finding[];
  /** Explains an empty findings list, null otherwise. */
  findingsNote: string | null;
}
