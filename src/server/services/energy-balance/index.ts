/** Adaptive expenditure for the signed-in user. Docs: docs/architecture/energy-balance.md */
import "server-only";
import { and, between, eq, sql } from "drizzle-orm";
import {
  ENERGY_BALANCE,
  estimateExpenditure,
  suggestTarget,
  type ExpenditureEstimate,
  type TargetSuggestion,
} from "@/domain/energy-balance";
import { addDays, dateRange, todayInTimezone, type IsoDate } from "@/lib/dates";
import { AppError, isAppError, validationError } from "@/lib/errors";
import { z } from "@/lib/zod";
import { inTransaction, type ServiceContext } from "@/server/context";
import { activities } from "@/server/db/schema";
import { calculateCaloriesForUser, type UserCalorieCalculation } from "@/server/services/calories";
import {
  getDefaultGoalProfile,
  upsertDefaultGoalProfile,
  type GoalProfileRow,
} from "@/server/services/goals";
import { getDailyTotals, refreshTargetsFrom } from "@/server/services/nutrition";
import { getProfile } from "@/server/services/profile";
import { listWeights } from "@/server/services/weight";

export interface EnergyBalanceReport {
  today: IsoDate;
  estimate: ExpenditureEstimate;
  /** The formula estimate for comparison; null while body data is incomplete. */
  formula: { expenditureKcal: number; targetKcal: number } | null;
  /** Calorie target of the default goal profile. */
  currentTargetKcal: number | null;
  /** True when logged activity is added to the daily budget on top of the target. */
  addsActivityCalories: boolean;
  suggestion: TargetSuggestion;
}

export interface AcceptedTarget {
  targetKcal: number;
  previous: { targetKcal: number; source: GoalProfileRow["calorieSource"] };
}

const todaySchema = z.iso.date("Ungültiges Datum.");

/** Missing body data is a normal state here, not an error. */
async function formulaFor(ctx: ServiceContext): Promise<UserCalorieCalculation | null> {
  try {
    return await calculateCaloriesForUser(ctx);
  } catch (err) {
    if (isAppError(err) && err.code === "VALIDATION") return null;
    throw err;
  }
}

/** Mean logged activity kcal per day over all days of the window. */
async function meanActivityKcal(ctx: ServiceContext, from: IsoDate, to: IsoDate): Promise<number> {
  const [row] = await ctx.db
    .select({ total: sql<number>`coalesce(sum(${activities.caloriesBurned}), 0)::float8`.mapWith(Number) })
    .from(activities)
    .where(and(eq(activities.userId, ctx.userId), between(activities.date, from, to)));
  return (row?.total ?? 0) / dateRange(from, to).length;
}

/**
 * Estimated expenditure from the last weeks of diary and weigh-ins, compared with the formula,
 * plus a suggested target when the data supports one. Read-only.
 */
export async function getEnergyBalance(
  ctx: ServiceContext,
  input: { today?: IsoDate } = {},
): Promise<EnergyBalanceReport> {
  const parsed = todaySchema.safeParse(input.today ?? todayInTimezone(ctx.timezone));
  if (!parsed.success) throw validationError({ today: ["Ungültiges Datum."] });
  const today = parsed.data;
  const from = addDays(today, -ENERGY_BALANCE.maxWindowDays);

  const [days, weights, profile, goal, formula] = await Promise.all([
    getDailyTotals(ctx, from, addDays(today, -1)),
    listWeights(ctx, { from, to: today }),
    getProfile(ctx),
    getDefaultGoalProfile(ctx),
    formulaFor(ctx),
  ]);

  const estimate = estimateExpenditure({
    today,
    intake: days.map((d) => ({ date: d.date, kcal: d.totals.kcal })),
    weights,
  });
  const addedActivityKcal =
    profile.addActivityCalories && estimate.status === "ok"
      ? await meanActivityKcal(ctx, estimate.from, estimate.to)
      : 0;

  return {
    today,
    estimate,
    formula: formula ? { expenditureKcal: formula.tdee, targetKcal: formula.target } : null,
    currentTargetKcal: goal?.calorieTarget ?? null,
    addsActivityCalories: profile.addActivityCalories,
    suggestion: suggestTarget({
      estimate,
      formula,
      body: formula?.input.body ?? null,
      goal: formula?.input.goal ?? { type: profile.goalType, pace: profile.goalPace },
      currentTargetKcal: goal?.calorieTarget ?? null,
      addedActivityKcal,
    }),
  };
}

/** The new calorie target with the user's way of splitting macros kept. */
function withCalorieTarget(profile: GoalProfileRow, calorieTarget: number) {
  const base = { calorieTarget, calorieSource: "calculated" as const, macroMode: profile.macroMode };
  if (profile.macroMode === "percent") {
    return {
      ...base,
      percents: { protein: profile.proteinPct!, carbs: profile.carbsPct!, fat: profile.fatPct! },
    };
  }
  if (profile.macroMode === "grams") {
    return { ...base, grams: { proteinG: profile.proteinG, fatG: profile.fatG } };
  }
  return base;
}

/**
 * Makes the current suggestion the default target from today on; past days keep their snapshot.
 * `targetKcal` is what the user saw: a suggestion that has changed since is not applied.
 */
export async function acceptSuggestedTarget(
  ctx: ServiceContext,
  input: { targetKcal: number },
): Promise<AcceptedTarget> {
  return inTransaction(ctx, async (tx) => {
    const today = todayInTimezone(tx.timezone);
    const { suggestion } = await getEnergyBalance(tx, { today });
    const profile = await getDefaultGoalProfile(tx);
    if (suggestion.status !== "available" || suggestion.targetKcal !== input.targetKcal || !profile) {
      throw new AppError(
        "CONFLICT",
        "Der Vorschlag hat sich inzwischen geändert. Bitte sieh ihn dir noch einmal an.",
      );
    }
    await upsertDefaultGoalProfile(tx, withCalorieTarget(profile, suggestion.targetKcal));
    await refreshTargetsFrom(tx, today);
    return {
      targetKcal: suggestion.targetKcal,
      previous: { targetKcal: profile.calorieTarget, source: profile.calorieSource },
    };
  });
}

/**
 * Takes an accepted suggestion back. Refused when the target has been changed since, so an old
 * "Rückgängig" cannot overwrite a newer choice.
 */
export async function restoreTarget(ctx: ServiceContext, input: AcceptedTarget): Promise<void> {
  await inTransaction(ctx, async (tx) => {
    const profile = await getDefaultGoalProfile(tx);
    if (!profile || profile.calorieTarget !== input.targetKcal) {
      throw new AppError(
        "CONFLICT",
        "Dein Ziel wurde inzwischen geändert. Du findest es in den Einstellungen.",
      );
    }
    await upsertDefaultGoalProfile(tx, {
      ...withCalorieTarget(profile, input.previous.targetKcal),
      calorieSource: input.previous.source,
    });
    await refreshTargetsFrom(tx, todayInTimezone(tx.timezone));
  });
}
