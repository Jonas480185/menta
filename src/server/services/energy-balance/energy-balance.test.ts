import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { addDays, todayInTimezone } from "@/lib/dates";
import type { ServiceContext } from "@/server/context";
import type { Db } from "@/server/db/create";
import { activities, dailyNutrition, mealEntries, weightEntries } from "@/server/db/schema";
import { getDefaultGoalProfile, upsertDefaultGoalProfile } from "@/server/services/goals";
import { getDailyTargets } from "@/server/services/nutrition";
import { createTestDb, createTestUser } from "@/test/db";
import { acceptSuggestedTarget, getEnergyBalance, restoreTarget } from "./index";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const today = todayInTimezone("Europe/Berlin");

/** 40 days of eating 2400 kcal while losing 500 kcal a day: an expenditure of 2900. */
async function setup({ addActivity = false, days = 40, calorieTarget = 2100 } = {}) {
  const ctx = await createTestUser(db, {
    sex: "male",
    birthDate: "1993-05-12",
    heightCm: 180,
    startWeightKg: 84,
    activityLevel: "moderate",
    goalType: "lose",
    goalPace: "moderate",
    addActivityCalories: addActivity,
  });
  await upsertDefaultGoalProfile(ctx, {
    calorieTarget,
    calorieSource: "manual",
    macroMode: "grams",
    grams: { proteinG: 160, fatG: 70 },
  });
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i - days));
  await db.insert(mealEntries).values(
    dates.map((date) => ({
      userId: ctx.userId,
      date,
      mealId: ctx.mealIds.lunch,
      foodName: "Tagessumme",
      servingLabel: "1 Portion",
      servingGrams: 100,
      quantity: 1,
      grams: 100,
      kcal: 2400,
      proteinG: 150,
      carbsG: 250,
      fatG: 80,
    })),
  );
  await db.insert(weightEntries).values(
    [...dates, today].map((date, i) => ({
      userId: ctx.userId,
      date,
      weightKg: Math.round((86 - (i * 500) / 7700) * 100) / 100,
    })),
  );
  if (addActivity) {
    await db.insert(activities).values(
      dates.map((date) => ({
        userId: ctx.userId,
        date,
        type: "cardio" as const,
        name: "Laufen",
        caloriesBurned: 300,
      })),
    );
  }
  return ctx;
}

const snapshot = (ctx: ServiceContext, date: string) => ({
  userId: ctx.userId,
  date,
  targetCalories: 2100,
  targetProteinG: 160,
  targetCarbsG: 210,
  targetFatG: 70,
});

describe("getEnergyBalance", () => {
  it("measures expenditure and compares it with the formula", async () => {
    const report = await getEnergyBalance(await setup(), { today });
    expect(report.estimate.status).toBe("ok");
    if (report.estimate.status !== "ok") return;
    expect(report.estimate.expenditureKcal).toBeGreaterThan(2870);
    expect(report.estimate.expenditureKcal).toBeLessThan(2930);
    expect(report.formula?.expenditureKcal).toBeGreaterThan(2500);
    expect(report.currentTargetKcal).toBe(2100);
    expect(report.suggestion).toMatchObject({ status: "available", targetKcal: 2400 });
  });

  it("takes added activity out of the base target", async () => {
    // 2900 measured − 300 added back − 500 deficit.
    const report = await getEnergyBalance(await setup({ addActivity: true, calorieTarget: 2300 }), { today });
    expect(report.addsActivityCalories).toBe(true);
    expect(report.suggestion).toMatchObject({
      status: "available",
      targetKcal: 2100,
      addedActivityKcal: 300,
    });
  });

  it("says what is missing for a new user", async () => {
    const report = await getEnergyBalance(await setup({ days: 5 }), { today });
    expect(report.estimate.status).toBe("insufficient");
    expect(report.suggestion).toEqual({ status: "none", reason: "no_estimate" });
  });

  it("sees only the user's own data", async () => {
    await setup();
    const other = await createTestUser(db);
    const report = await getEnergyBalance(other, { today });
    expect(report.estimate).toMatchObject({ usableDays: 0, weighIns: 0 });
    expect(report.formula).toBeNull();
  });

  it("rejects an impossible date", async () => {
    await expect(getEnergyBalance(await createTestUser(db), { today: "2026-02-31" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });
});

describe("acceptSuggestedTarget", () => {
  it("applies the target from today on and leaves past days frozen", async () => {
    const ctx = await setup();
    const yesterday = addDays(today, -1);
    await db.insert(dailyNutrition).values([snapshot(ctx, yesterday), snapshot(ctx, today)]);

    await acceptSuggestedTarget(ctx, { targetKcal: 2400 });

    const profile = await getDefaultGoalProfile(ctx);
    expect(profile).toMatchObject({
      calorieTarget: 2400,
      calorieSource: "calculated",
      proteinG: 160,
      fatG: 70,
    });
    expect((await getDailyTargets(ctx, today))?.calories).toBe(2400);
    const [past] = await db
      .select()
      .from(dailyNutrition)
      .where(and(eq(dailyNutrition.userId, ctx.userId), eq(dailyNutrition.date, yesterday)));
    expect(past.targetCalories).toBe(2100);
  });

  it("refuses a value that is not the current suggestion", async () => {
    const ctx = await setup();
    await expect(acceptSuggestedTarget(ctx, { targetKcal: 1200 })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect((await getDefaultGoalProfile(ctx))?.calorieTarget).toBe(2100);
  });

  it("restores the previous target and its source", async () => {
    const ctx = await setup();
    const accepted = await acceptSuggestedTarget(ctx, { targetKcal: 2400 });
    expect(accepted.previous).toEqual({ targetKcal: 2100, source: "manual" });

    await restoreTarget(ctx, accepted);

    expect(await getDefaultGoalProfile(ctx)).toMatchObject({
      calorieTarget: 2100,
      calorieSource: "manual",
      proteinG: 160,
    });
    expect((await getDailyTargets(ctx, today))?.calories).toBe(2100);
  });

  it("does not undo over a target chosen since", async () => {
    const ctx = await setup();
    const accepted = await acceptSuggestedTarget(ctx, { targetKcal: 2400 });
    await upsertDefaultGoalProfile(ctx, {
      calorieTarget: 2250,
      calorieSource: "manual",
      macroMode: "grams",
      grams: { proteinG: 160, fatG: 70 },
    });
    await expect(restoreTarget(ctx, accepted)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getDefaultGoalProfile(ctx))?.calorieTarget).toBe(2250);
  });
});
