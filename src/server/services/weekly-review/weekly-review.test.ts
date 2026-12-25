import { beforeAll, describe, expect, it } from "vitest";
import { addDays, todayInTimezone } from "@/lib/dates";
import type { Db } from "@/server/db/create";
import { activities } from "@/server/db/schema";
import { createTestDb, createTestUser } from "@/test/db";
import {
  createTestEntry,
  createTestFood,
  createTestGoalProfile,
  createTestWeightEntry,
} from "@/test/factories";
import { getWeeklyReview } from "./index";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const MONDAY = "2026-03-09";

describe("getWeeklyReview", () => {
  it("collects entries, targets, activity and weight of the week and the one before", async () => {
    const ctx = await createTestUser(db, { addActivityCalories: true });
    await createTestGoalProfile(ctx, { calorieTarget: 2000 });
    await createTestGoalProfile(ctx, { kind: "training", weekdays: [3], calorieTarget: 2400 });
    const food = await createTestFood(db, { name: "Linsen", kcal: 100, proteinG: 9 });
    const mealId = ctx.mealIds.lunch;
    for (const offset of [-7, -6, 0, 1, 2]) {
      await createTestEntry(ctx, { mealId, date: addDays(MONDAY, offset), food, quantity: 50 });
    }
    await db
      .insert(activities)
      .values({ userId: ctx.userId, date: MONDAY, type: "other", name: "Lauf", caloriesBurned: 250 });
    await createTestWeightEntry(ctx, { date: "2026-03-01", weightKg: 80 });
    await createTestWeightEntry(ctx, { date: "2026-03-10", weightKg: 78 });

    // Any day of the week addresses the same review.
    const r = await getWeeklyReview(ctx, { weekStart: "2026-03-12" });

    expect(r.weekStart).toBe(MONDAY);
    expect(r.isRunning).toBe(false);
    expect(r.days.map((d) => d.targetKcal)).toEqual([2000, 2000, 2400, 2000, 2000, 2000, 2000]);
    expect(r.days[0]).toMatchObject({ activityKcal: 250, budgetKcal: 2250, kcal: 1500 });
    expect(r.days[0].meals).toEqual([{ mealId, name: "Mittagessen", kcal: 1500 }]);
    expect(r.loggedDays).toBe(3);
    expect(r.comparison?.previous?.days).toBe(2);
    expect(r.topByKcal[0]).toMatchObject({ name: "Linsen", count: 3, kcal: 4500 });
    expect(r.weight?.weighIns).toBe(1);
    expect(r.weight?.changeKg).toBeLessThan(0);
  });

  it("is empty for a new user, for the running week and for someone else's data", async () => {
    const owner = await createTestUser(db);
    const food = await createTestFood(db);
    await createTestEntry(owner, { mealId: owner.mealIds.lunch, date: MONDAY, food });
    const other = await createTestUser(db);

    const r = await getWeeklyReview(other, { weekStart: MONDAY });
    expect(r.loggedDays).toBe(0);
    expect(r.days[0].targetKcal).toBeNull();
    expect(r.topByKcal).toEqual([]);

    const now = await getWeeklyReview(other, { weekStart: todayInTimezone(other.timezone) });
    expect(now.isRunning).toBe(true);
    const future = await getWeeklyReview(other, { weekStart: "2099-01-05" });
    expect(future.days.every((d) => d.state === "future")).toBe(true);
  });

  it("compares the weight change with the week before for weekly weigh-ins", async () => {
    const ctx = await createTestUser(db);
    // One weigh-in every Monday, so none falls on the Sunday the comparison starts from.
    for (let week = 0; week < 6; week++) {
      await createTestWeightEntry(ctx, { date: addDays(MONDAY, -7 * week), weightKg: 80 + week * 0.5 });
    }
    const r = await getWeeklyReview(ctx, { weekStart: MONDAY });
    expect(r.weight?.previousChangeKg).toBeLessThan(0);
  });

  it("rejects malformed dates", async () => {
    const ctx = await createTestUser(db);
    await expect(getWeeklyReview(ctx, { weekStart: "2026-02-31" })).rejects.toThrow();
  });
});
