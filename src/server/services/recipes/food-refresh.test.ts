import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, createTestUser } from "@/test/db";
import type { Db } from "@/server/db/create";
import { foods, mealEntries } from "@/server/db/schema";
import { addEntry } from "@/server/services/logging";
import { createUserFood, updateUserFood, type UserFoodInput } from "@/server/services/user-foods";
import { createRecipe, listRecipes, updateRecipe } from "./index";

let db: Db;

beforeAll(async () => {
  db = await createTestDb();
});

const muesli: UserFoodInput = {
  name: "Hausmüsli",
  basis: "g",
  servingLabel: "1 Schale",
  servingGrams: 50,
  kcal: 200,
  proteinG: 6,
  carbsG: 30,
  fatG: 6,
};

async function setup() {
  const ctx = await createTestUser(db);
  const food = await createUserFood(ctx, muesli);
  const servings = await db.query.foodServings.findMany({ where: (s, { eq: is }) => is(s.foodId, food.id) });
  const bowl = servings.find((s) => s.unit === "serving")!;
  const input = {
    name: "Frühstücksschale",
    description: null,
    servings: 2,
    totalWeightG: null,
    ingredients: [{ foodId: food.id, servingId: bowl.id, quantity: 2 }],
  };
  const recipe = await createRecipe(ctx, input);
  return { ctx, food, recipe, input };
}

const stored = async (foodId: string) => (await db.select().from(foods).where(eq(foods.id, foodId)))[0];

describe("editing a custom food", () => {
  it("refreshes the stored values of recipes that contain it", async () => {
    const { ctx, food, recipe } = await setup();
    expect((await stored(recipe.foodId)).kcal).toBeCloseTo(400);

    await updateUserFood(ctx, food.id, { ...muesli, kcal: 150 });

    expect((await stored(recipe.foodId)).kcal).toBeCloseTo(300);
    const [listed] = await listRecipes(ctx);
    expect(listed.perServing?.kcal).toBeCloseTo(150);
  });

  it("follows a changed portion size", async () => {
    const { ctx, food, recipe } = await setup();
    await updateUserFood(ctx, food.id, { ...muesli, servingGrams: 80, kcal: 320 });
    const [listed] = await listRecipes(ctx);
    // Two bowls of 80 g, split over two portions.
    expect(listed.servingGrams).toBeCloseTo(80);
    expect((await stored(recipe.foodId)).kcal).toBeCloseTo(400);
  });

  it("reaches recipes that use an affected recipe as an ingredient", async () => {
    const { ctx, food, recipe } = await setup();
    const outer = await createRecipe(ctx, {
      name: "Doppelte Schale",
      description: null,
      servings: 1,
      totalWeightG: null,
      ingredients: [{ foodId: recipe.foodId, servingId: null, quantity: 100 }],
    });
    await updateUserFood(ctx, food.id, { ...muesli, kcal: 150 });
    expect((await stored(outer.foodId)).kcal).toBeCloseTo(300);
  });

  it("does the same when the inner recipe itself is edited, and survives a cycle", async () => {
    const { ctx, recipe, input } = await setup();
    const outer = await createRecipe(ctx, {
      name: "Außen",
      description: null,
      servings: 1,
      totalWeightG: null,
      ingredients: [{ foodId: recipe.foodId, servingId: null, quantity: 100 }],
    });
    await updateRecipe(ctx, recipe.id, {
      ...input,
      ingredients: [...input.ingredients, { foodId: outer.foodId, servingId: null, quantity: 100 }],
    });
    expect((await stored(outer.foodId)).kcal).toBeCloseTo((await stored(recipe.foodId)).kcal, -2);
  });

  it("keeps the food plausible when the cooked weight no longer fits", async () => {
    const { ctx, food, recipe, input } = await setup();
    await updateRecipe(ctx, recipe.id, { ...input, totalWeightG: 90 });
    await updateUserFood(ctx, food.id, { ...muesli, proteinG: 15, carbsG: 25, fatG: 6 });
    const row = await stored(recipe.foodId);
    expect(row.proteinG + row.carbsG + row.fatG).toBeLessThanOrEqual(105.01);
  });

  it("leaves past diary entries as they were", async () => {
    const { ctx, food, recipe } = await setup();
    const entry = await addEntry(ctx, {
      date: "2026-03-18",
      mealId: ctx.mealIds.breakfast,
      foodId: recipe.foodId,
      servingId: null,
      quantity: 1,
    });
    await updateUserFood(ctx, food.id, { ...muesli, kcal: 150 });
    const [after] = await db.select().from(mealEntries).where(eq(mealEntries.id, entry.id));
    expect(after).toEqual(entry);
  });
});
