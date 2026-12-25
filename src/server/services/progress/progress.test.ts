import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/create";
import { activities, mealEntries } from "@/server/db/schema";
import { createTestDb, createTestUser } from "@/test/db";
import { getIntakeHistory } from "./index";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const entry = (userId: string, date: string, mealId: string, kcal: number) => ({
  userId,
  date,
  mealId,
  foodName: "Testessen",
  servingLabel: "1 Portion",
  servingGrams: 100,
  quantity: 1,
  grams: 100,
  kcal,
  proteinG: 10,
  carbsG: 10,
  fatG: 10,
});

describe("getIntakeHistory", () => {
  it("returns logged days and the average per meal in day order, scoped to the user", async () => {
    const ctx = await createTestUser(db);
    const other = await createTestUser(db);
    await db
      .insert(mealEntries)
      .values([
        entry(ctx.userId, "2026-03-01", ctx.mealIds.dinner, 800),
        entry(ctx.userId, "2026-03-01", ctx.mealIds.breakfast, 400),
        entry(ctx.userId, "2026-03-02", ctx.mealIds.breakfast, 600),
        entry(other.userId, "2026-03-01", other.mealIds.lunch, 999),
      ]);
    await db.insert(activities).values({
      userId: ctx.userId,
      date: "2026-03-01",
      type: "cardio",
      name: "Laufen",
      caloriesBurned: 300,
    });

    const history = await getIntakeHistory(ctx, "2026-03-01", "2026-03-07");

    expect(history.days.map((d) => [d.date, d.kcal])).toEqual([
      ["2026-03-01", 1200],
      ["2026-03-02", 600],
    ]);
    expect(history.meals.map((m) => [m.name, m.kcal])).toEqual([
      ["Frühstück", 500],
      ["Abendessen", 400],
    ]);
  });
});
