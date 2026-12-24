import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/create";
import { createTestDb, createTestUser } from "@/test/db";
import { createTestEntry, createTestFood, createTestGoalProfile, createTestRecipe } from "@/test/factories";
import { toggleFavorite } from "@/server/services/foods";
import { addEntry } from "@/server/services/logging";
import { getSuggestions } from "./index";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const DATE = "2026-03-10";

describe("getSuggestions", () => {
  it("explains an empty result", async () => {
    const ctx = await createTestUser(db);
    expect((await getSuggestions(ctx, { date: DATE })).empty?.reason).toBe("no_targets");
    await createTestGoalProfile(ctx);
    expect((await getSuggestions(ctx, { date: DATE })).empty?.reason).toBe("no_history");
  });

  it("suggests history, favorites and recipes with the usual portion, ready to log", async () => {
    const ctx = await createTestUser(db);
    await createTestGoalProfile(ctx, { calorieTarget: 2000 });
    const skyr = await createTestFood(db, {
      name: "Skyr",
      kcal: 63,
      proteinG: 11,
      carbsG: 4,
      fatG: 0,
      servings: [{ label: "1 Becher (150 g)", amount: 1, unit: "cup", grams: 150, sortOrder: 1 }],
    });
    const cup = skyr.servings.find((s) => s.grams === 150)!;
    const mealId = ctx.mealIds.breakfast;
    // Twice two cups, then once one: two is what this user usually eats.
    for (const [date, quantity] of [
      ["2026-03-05", 2],
      ["2026-03-06", 2],
      ["2026-03-07", 1],
    ] as const) {
      await createTestEntry(ctx, { mealId, date, food: skyr, servingId: cup.id, quantity });
    }
    const tofu = await createTestFood(db, {
      name: "Tofu",
      kcal: 120,
      proteinG: 13,
      servings: [{ label: "1 Stück (100 g)", amount: 1, unit: "piece", grams: 100, isDefault: true }],
    });
    await toggleFavorite(ctx, tofu.id);
    const lentils = await createTestFood(db, { name: "Rote Linsen", kcal: 110, proteinG: 9 });
    const { food: soup } = await createTestRecipe(ctx, {
      name: "Gemüsesuppe",
      ingredients: [{ food: lentils, grams: 400 }],
    });

    const r = await getSuggestions(ctx, { date: DATE, mealId });
    expect(r.remaining?.kcal).toBe(2000);
    expect(r.items.map((i) => i.name).sort()).toEqual(["Gemüsesuppe", "Skyr", "Tofu"]);
    expect(r.items[0]).toMatchObject({ foodId: skyr.id, servingId: cup.id, quantity: 2, grams: 300 });
    expect(r.items.find((i) => i.foodId === soup.id)).toMatchObject({ kind: "recipe", grams: 200 });
    expect(r.items.find((i) => i.foodId === tofu.id)?.isFavorite).toBe(true);

    const s = r.items[0];
    const row = await addEntry(ctx, {
      date: DATE,
      mealId,
      foodId: s.foodId,
      servingId: s.servingId,
      quantity: s.quantity,
    });
    expect(row.kcal).toBeCloseTo(s.kcal);
  });

  it("never shows another user's foods or habits", async () => {
    const owner = await createTestUser(db);
    const food = await createTestFood(db, {
      name: "Privates Müsli",
      source: "user",
      visibility: "private",
      ownerUserId: owner.userId,
      kcal: 380,
    });
    await createTestEntry(owner, { mealId: owner.mealIds.lunch, date: "2026-03-09", food });

    const other = await createTestUser(db);
    await createTestGoalProfile(other);
    expect((await getSuggestions(other, { date: DATE })).empty?.reason).toBe("no_history");
    await expect(getSuggestions(other, { date: DATE, mealId: owner.mealIds.lunch })).rejects.toThrow(
      /Mahlzeit/,
    );
  });
});
