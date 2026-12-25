import "server-only";
import { and, asc, between, eq, sql } from "drizzle-orm";
import type { DailyTargets } from "@/domain/nutrition";
import {
  buildWeeklyReview,
  weeklyReviewInputSchema,
  weekStartOf,
  type ReviewWeightPoint,
  type WeeklyReview,
  type WeeklyReviewRequest,
} from "@/domain/weekly-review";
import { addDays, dateRange, type IsoDate } from "@/lib/dates";
import type { ServiceContext } from "@/server/context";
import {
  activities,
  dailyNutrition,
  goalProfiles,
  mealEntries,
  meals,
  userProfiles,
} from "@/server/db/schema";
import { resolveGoalProfilesForRange } from "@/server/services/goals/resolve";
import { todayFor } from "@/server/services/nutrition/dates";
import { targetsFromProfile, targetsFromSnapshot } from "@/server/services/nutrition/targets";
import { getWeightTrend } from "@/server/services/weight";

/** The range version of `getDailyTargets`, with the same precedence and a fixed number of queries. */
async function targetsForRange(
  ctx: ServiceContext,
  from: IsoDate,
  to: IsoDate,
): Promise<Map<IsoDate, DailyTargets | null>> {
  const today = todayFor(ctx);
  const snapshots = await ctx.db
    .select({ day: dailyNutrition, profile: goalProfiles })
    .from(dailyNutrition)
    .leftJoin(
      goalProfiles,
      and(eq(goalProfiles.id, dailyNutrition.goalProfileId), eq(goalProfiles.userId, ctx.userId)),
    )
    .where(and(eq(dailyNutrition.userId, ctx.userId), between(dailyNutrition.date, from, to)));
  const resolved = await resolveGoalProfilesForRange(ctx, from, to);
  const byDate = new Map(snapshots.map((s) => [s.day.date, s]));

  return new Map(
    dateRange(from, to).map((date) => {
      const snapshot = byDate.get(date);
      const frozen = snapshot ? targetsFromSnapshot(snapshot.day, snapshot.profile?.name ?? null) : null;
      if (frozen && date < today) return [date, frozen];
      const profile =
        snapshot?.day.profileOverridden && snapshot.profile ? snapshot.profile : resolved.get(date);
      return [date, profile ? targetsFromProfile(profile) : frozen];
    }),
  );
}

/** Counted activity kcal per day, empty when the user does not add them to the budget. */
async function activityForRange(
  ctx: ServiceContext,
  from: IsoDate,
  to: IsoDate,
): Promise<Map<IsoDate, number>> {
  const rows = await ctx.db
    .select({
      date: activities.date,
      kcal: sql<number>`coalesce(sum(${activities.caloriesBurned}), 0)::float8`.mapWith(Number),
    })
    .from(activities)
    .innerJoin(userProfiles, eq(userProfiles.userId, activities.userId))
    .where(
      and(
        eq(activities.userId, ctx.userId),
        eq(userProfiles.addActivityCalories, true),
        between(activities.date, from, to),
      ),
    )
    .groupBy(activities.date);
  return new Map(rows.map((r) => [r.date, r.kcal]));
}

async function weightForRange(ctx: ServiceContext, from: IsoDate, to: IsoDate): Promise<ReviewWeightPoint[]> {
  const today = todayFor(ctx);
  const end = to < today ? to : today;
  if (end < from) return [];
  const trend = await getWeightTrend(ctx, { from, to: end });
  return trend.points.map((p) => ({ date: p.date, trend: p.trend, weighed: p.weightKg !== null }));
}

/** Review of the Monday-to-Sunday week containing `weekStart`, compared with the week before. */
export async function getWeeklyReview(
  ctx: ServiceContext,
  input: WeeklyReviewRequest,
): Promise<WeeklyReview> {
  const weekStart = weekStartOf(weeklyReviewInputSchema.parse(input).weekStart);
  const from = addDays(weekStart, -7);
  const to = addDays(weekStart, 6);

  const [mealRows, entries, targets, activityKcal, weight] = await Promise.all([
    ctx.db
      .select({ id: meals.id, name: meals.name })
      .from(meals)
      .where(eq(meals.userId, ctx.userId))
      .orderBy(asc(meals.sortOrder), asc(meals.createdAt), asc(meals.id)),
    ctx.db
      .select({
        date: mealEntries.date,
        mealId: mealEntries.mealId,
        foodId: mealEntries.foodId,
        foodName: mealEntries.foodName,
        brandName: mealEntries.brandName,
        kcal: mealEntries.kcal,
        proteinG: mealEntries.proteinG,
        carbsG: mealEntries.carbsG,
        fatG: mealEntries.fatG,
      })
      .from(mealEntries)
      .where(and(eq(mealEntries.userId, ctx.userId), between(mealEntries.date, from, to)))
      .orderBy(asc(mealEntries.date), asc(mealEntries.loggedAt), asc(mealEntries.id)),
    targetsForRange(ctx, from, to),
    activityForRange(ctx, from, to),
    // Further back than the two weeks: each change is measured from the day before its week, and
    // needs a weigh-in before that day, which may be a while ago.
    weightForRange(ctx, addDays(from, -28), to),
  ]);

  return buildWeeklyReview({
    weekStart,
    today: todayFor(ctx),
    meals: mealRows,
    entries,
    targets,
    activityKcal,
    weight,
  });
}
