/** What the progress overview needs about eating in one time span. */
import "server-only";
import { and, asc, between, eq, sql } from "drizzle-orm";
import type { IntakeDayTotals } from "@/domain/progress";
import type { IsoDate } from "@/lib/dates";
import type { ServiceContext } from "@/server/context";
import { activities, mealEntries, meals } from "@/server/db/schema";
import { getDailyTotals } from "@/server/services/nutrition";
import { getProfile } from "@/server/services/profile";

export interface IntakeHistory {
  /** Logged days, ascending. */
  days: IntakeDayTotals[];
  /** Average kcal per meal over the logged days, in the order of the day. */
  meals: { id: string; name: string; kcal: number }[];
}

async function countedActivity(
  ctx: ServiceContext,
  from: IsoDate,
  to: IsoDate,
): Promise<Map<IsoDate, number>> {
  const profile = await getProfile(ctx);
  if (!profile.addActivityCalories) return new Map();
  const rows = await ctx.db
    .select({
      date: activities.date,
      kcal: sql<number>`coalesce(sum(${activities.caloriesBurned}), 0)`.mapWith(Number),
    })
    .from(activities)
    .where(and(eq(activities.userId, ctx.userId), between(activities.date, from, to)))
    .groupBy(activities.date);
  return new Map(rows.map((r) => [r.date, r.kcal]));
}

export async function getIntakeHistory(
  ctx: ServiceContext,
  from: IsoDate,
  to: IsoDate,
): Promise<IntakeHistory> {
  const [rows, activity, perMeal] = await Promise.all([
    getDailyTotals(ctx, from, to),
    countedActivity(ctx, from, to),
    ctx.db
      .select({
        id: meals.id,
        name: meals.name,
        kcal: sql<number>`coalesce(sum(${mealEntries.kcal}), 0)`.mapWith(Number),
      })
      .from(mealEntries)
      .innerJoin(meals, eq(meals.id, mealEntries.mealId))
      .where(and(eq(mealEntries.userId, ctx.userId), between(mealEntries.date, from, to)))
      .groupBy(meals.id)
      .orderBy(asc(meals.sortOrder), asc(meals.createdAt), asc(meals.id)),
  ]);

  const days = rows.map((r): IntakeDayTotals => ({
    date: r.date,
    kcal: r.totals.kcal,
    proteinG: r.totals.proteinG,
    carbsG: r.totals.carbsG,
    fatG: r.totals.fatG,
    target: r.targets
      ? {
          kcal: r.targets.calories + (activity.get(r.date) ?? 0),
          proteinG: r.targets.proteinG,
          carbsG: r.targets.carbsG,
          fatG: r.targets.fatG,
        }
      : null,
  }));
  return { days, meals: perMeal.map((m) => ({ ...m, kcal: days.length ? m.kcal / days.length : 0 })) };
}
