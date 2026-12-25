import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, createTestUser } from "@/test/db";
import { createTestFood, createTestGoalProfile } from "@/test/factories";
import type { Db } from "@/server/db/create";
import {
  addEntry,
  copyEntries,
  copyEntriesReturningIds,
  deleteEntries,
  deleteEntry,
  restoreEntry,
  updateEntry,
} from "./index";
import { getCountedActivityByDate, getDaySummary } from "@/server/services/nutrition";
import { addActivity, setAddActivityCalories } from "@/server/services/activity";
import { getQuickPicks, searchFoods, toggleFavorite } from "@/server/services/foods";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const DATE = "2026-03-02";

describe("meal logging", () => {
  it("adds, edits, deletes, restores and copies entries with correct nutrition", async () => {
    const ctx = await createTestUser(db);
    await createTestGoalProfile(ctx, {
      isDefault: true,
      calorieTarget: 2000,
      proteinG: 150,
      carbsG: 200,
      fatG: 67,
    });
    const oats = await createTestFood(db, {
      name: "Haferflocken",
      kcal: 372,
      proteinG: 13.5,
      carbsG: 58.7,
      fatG: 7,
    });
    const portion = oats.servings.find((s) => s.grams === 30)!;

    const e = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: oats.id,
      servingId: portion.id,
      quantity: 2,
    });
    expect(e.grams).toBe(60);
    expect(e.kcal).toBeCloseTo(223.2, 5);

    let day = await getDaySummary(ctx, DATE);
    expect(day.consumed.kcal).toBeCloseTo(223.2, 5);
    expect(day.targets?.calories).toBe(2000);

    await updateEntry(ctx, e.id, { quantity: 1 });
    day = await getDaySummary(ctx, DATE);
    expect(day.consumed.proteinG).toBeCloseTo(4.05, 5);

    const removed = await deleteEntry(ctx, e.id);
    expect((await getDaySummary(ctx, DATE)).entryCount).toBe(0);
    await restoreEntry(ctx, removed);
    expect((await getDaySummary(ctx, DATE)).entryCount).toBe(1);

    expect(await copyEntries(ctx, { date: DATE }, { date: "2026-03-03" })).toBe(1);
    expect((await getDaySummary(ctx, "2026-03-03")).consumed.kcal).toBeCloseTo(111.6, 5);
  });

  it("records usage for quick picks and ranks history first", async () => {
    const ctx = await createTestUser(db);
    const a = await createTestFood(db, { name: "Skyr Natur", kcal: 63, proteinG: 11, carbsG: 4, fatG: 0.2 });
    await createTestFood(db, { name: "Skyr Vanille", kcal: 80, proteinG: 10, carbsG: 9, fatG: 0.2 });
    await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.snacks,
      foodId: a.id,
      servingId: null,
      quantity: 1.5,
    });

    const picks = await getQuickPicks(ctx);
    expect(picks[0]).toMatchObject({ id: a.id, section: "recent" });
    // The row names the amount the plus will log, not the default serving.
    expect(picks[0].repeat).toEqual({ label: "150 g", grams: 150 });

    const res = await searchFoods(ctx, "skyr", { includeExternal: false });
    expect(res.items[0].id).toBe(a.id);
    expect(await toggleFavorite(ctx, a.id)).toBe(true);
  });

  it("copies one entry, returns the new ids and removes only the user's own", async () => {
    const ctx = await createTestUser(db);
    const other = await createTestUser(db);
    const food = await createTestFood(db, { name: "Apfel", kcal: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 });
    const base = { date: DATE, mealId: ctx.mealIds.snacks, foodId: food.id, servingId: null, quantity: 1 };
    const first = await addEntry(ctx, base);
    await addEntry(ctx, base);

    const ids = await copyEntriesReturningIds(ctx, { date: DATE, entryId: first.id }, { date: "2026-03-05" });
    expect(ids).toHaveLength(1);
    expect((await getDaySummary(ctx, "2026-03-05")).entryCount).toBe(1);

    expect(await copyEntriesReturningIds(other, { date: DATE, entryId: first.id }, { date: DATE })).toEqual(
      [],
    );
    expect(await deleteEntries(other, ids)).toBe(0);
    expect(await deleteEntries(ctx, ids)).toBe(1);
    expect((await getDaySummary(ctx, DATE)).entryCount).toBe(2);
  });

  it("reports activity per day only while the user counts it", async () => {
    const ctx = await createTestUser(db);
    const walk = { date: DATE, name: "Gartenarbeit", durationMin: 30, caloriesBurned: 150 };
    await addActivity(ctx, walk);
    await addActivity(ctx, walk);

    expect(await getCountedActivityByDate(ctx, DATE, DATE)).toEqual({});
    await setAddActivityCalories(ctx, true);
    expect(await getCountedActivityByDate(ctx, DATE, DATE)).toEqual({ [DATE]: 300 });
  });

  it("rejects foreign meals", async () => {
    const ctx = await createTestUser(db);
    const other = await createTestUser(db);
    const f = await createTestFood(db);
    await expect(
      addEntry(ctx, { date: DATE, mealId: other.mealIds.lunch, foodId: f.id, servingId: null, quantity: 1 }),
    ).rejects.toThrow(/Mahlzeit/);
  });
});

describe("search results", () => {
  it("shows on history hits the portion the one tap add would log", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db, {
      name: "Wiederholjoghurt",
      kcal: 60,
      servings: [{ label: "1 Becher", unit: "package", grams: 150, amount: 1, isDefault: true }],
    });
    await addEntry(ctx, {
      date: "2026-03-02",
      mealId: ctx.mealIds.lunch,
      foodId: food.id,
      servingId: null,
      quantity: 2.5,
    });
    const { items } = await searchFoods(ctx, "wiederholjoghurt", { includeExternal: false });
    expect(items[0].repeat).toMatchObject({ grams: 250 });
  });

  it("merges rows that read the same and capitalises the name", async () => {
    const ctx = await createTestUser(db);
    for (const name of ["quarkspeise", "Quarkspeise", "Quarkspeise"]) {
      await createTestFood(db, { source: "off", name, brandName: "Hofgut", kcal: 92.2 });
    }
    await createTestFood(db, { source: "off", name: "Quarkspeise", brandName: "Hofgut", kcal: 140 });
    const { items } = await searchFoods(ctx, "quarkspeise", { includeExternal: false });
    expect(items.map((i) => [i.name, Math.round(i.per100.kcal)]).sort()).toEqual([
      ["Quarkspeise", 140],
      ["Quarkspeise", 92],
    ]);
  });

  it("puts the everyday basic food and own foods first", async () => {
    const ctx = await createTestUser(db);
    for (let i = 0; i < 4; i++) {
      await createTestFood(db, { source: "off", name: "Milch", brandName: `Molkerei ${i}`, popularity: 900 });
    }
    await createTestFood(db, { name: "Fettarme Milch 1,5 %", kcal: 47 });
    const own = await createTestFood(db, {
      source: "user",
      name: "Milch vom Hof",
      ownerUserId: ctx.userId,
      visibility: "private",
    });
    const { items } = await searchFoods(ctx, "milch", { includeExternal: false });
    expect(items.slice(0, 2).map((i) => i.name)).toEqual(
      expect.arrayContaining(["Fettarme Milch 1,5 %", own.name]),
    );
  });
});
