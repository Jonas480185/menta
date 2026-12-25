import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, createTestUser } from "@/test/db";
import { createTestFood } from "@/test/factories";
import { resetEnvCache } from "@/lib/env";
import type { Db } from "@/server/db/create";
import { foods, mealEntries } from "@/server/db/schema";
import { addEntry, copyEntries, deleteEntry, restoreEntry, updateEntry } from "@/server/services/logging";
import { createUserFood, updateUserFood } from "@/server/services/user-foods";
import { getFoodForUser, quickPortion, searchFoods, lookupBarcode } from "@/server/services/foods";

const DATE = "2026-03-10";
let db: Db;
beforeAll(async () => {
  // Barcode lookups must not leave the machine.
  vi.stubEnv("FOOD_EXTERNAL_PROVIDERS_ENABLED", "false");
  resetEnvCache();
  db = await createTestDb();
});

const customFood = { name: "Hausmüsli", servingGrams: 40, kcal: 160, proteinG: 6, carbsG: 20, fatG: 5 };

async function reload(id: string) {
  const [row] = await db.select().from(mealEntries).where(eq(mealEntries.id, id));
  return row;
}

describe("entry snapshots", () => {
  it("moving an entry to another meal keeps its nutrients even after the food changed", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db, { kcal: 100 });
    const entry = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: null,
      quantity: 2,
    });
    await db.update(foods).set({ kcal: 500 }).where(eq(foods.id, food.id));

    const moved = await updateEntry(ctx, entry.id, {
      mealId: ctx.mealIds.lunch,
      servingId: null,
      quantity: 2,
      date: DATE,
    });
    expect(moved.mealId).toBe(ctx.mealIds.lunch);
    expect(moved.kcal).toBe(200);
  });

  it("editing an own food keeps the portion that diary entries point to", async () => {
    const ctx = await createTestUser(db);
    const food = await createUserFood(ctx, customFood);
    const portion = (await getFoodForUser(ctx, food.id)).servings.find((s) => s.isDefault)!;
    const entry = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: portion.id,
      quantity: 2,
    });

    await updateUserFood(ctx, food.id, { ...customFood, name: "Hausmüsli neu" });

    expect((await reload(entry.id)).servingId).toBe(portion.id);
    const changed = await updateEntry(ctx, entry.id, { quantity: 3 });
    expect(changed.grams).toBe(120);
  });

  it("scales the snapshot when the entry's portion no longer exists", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db, { kcal: 100 });
    const entry = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: food.servings.find((s) => s.isDefault)!.id,
      quantity: 2,
    });
    await db.update(mealEntries).set({ servingId: null }).where(eq(mealEntries.id, entry.id));

    const changed = await updateEntry(ctx, entry.id, { servingId: null, quantity: 4 });
    expect(changed.grams).toBe(120);
    expect(changed.kcal).toBeCloseTo(120);
    expect(changed.servingLabel).toBe("1 Portion (30 g)");
  });

  it("copied entries are appended after the entries already in the target meal", async () => {
    const ctx = await createTestUser(db);
    const [a, b, c, d] = await Promise.all(["A", "B", "C", "D"].map((name) => createTestFood(db, { name })));
    const log = (foodId: string, date: string) =>
      addEntry(ctx, { date, mealId: ctx.mealIds.breakfast, foodId, servingId: null, quantity: 1 });
    await log(a.id, "2026-03-09");
    await log(b.id, "2026-03-09");
    await log(c.id, DATE);
    await log(d.id, DATE);

    await copyEntries(ctx, { date: "2026-03-09" }, { date: DATE });

    const rows = await db.select().from(mealEntries).where(eq(mealEntries.userId, ctx.userId));
    const names = rows
      .filter((r) => r.date === DATE)
      .sort((x, y) => x.sortOrder - y.sortOrder)
      .map((r) => r.foodName);
    expect(names).toEqual(["C", "D", "A", "B"]);
  });
});

describe("saving without changing the amount", () => {
  it("keeps the snapshot of an entry stored as a 100 g portion", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db, { kcal: 100 });
    const base = food.servings.find((s) => s.grams === 100)!;
    const entry = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: base.id,
      quantity: 1.5,
    });
    await db.update(foods).set({ kcal: 500 }).where(eq(foods.id, food.id));

    // The form shows a "100 g" portion as plain grams and sends it back that way.
    const moved = await updateEntry(ctx, entry.id, {
      mealId: ctx.mealIds.lunch,
      servingId: null,
      quantity: 1.5,
      date: DATE,
    });
    expect(moved.kcal).toBe(150);
    expect(moved.grams).toBe(150);
  });
});

describe("repeating the last portion", () => {
  it("keeps a portion entered in grams instead of multiplying the default serving", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db);
    await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: null,
      quantity: 2.5,
    });
    expect(quickPortion(await getFoodForUser(ctx, food.id))).toEqual({ servingId: null, quantity: 2.5 });
  });
});

describe("input the client controls", () => {
  it("rejects dates that do not exist", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db);
    await expect(
      addEntry(ctx, {
        date: "2026-02-31",
        mealId: ctx.mealIds.breakfast,
        foodId: food.id,
        servingId: null,
        quantity: 1,
      }),
    ).rejects.toMatchObject({ name: "ZodError" });
  });

  it("restore does not accept another user's food", async () => {
    const owner = await createTestUser(db);
    const other = await createTestUser(db);
    const secret = await createUserFood(owner, customFood);
    const food = await createTestFood(db);
    const entry = await addEntry(other, {
      date: DATE,
      mealId: other.mealIds.breakfast,
      foodId: food.id,
      servingId: null,
      quantity: 1,
    });
    await deleteEntry(other, entry.id);

    await expect(restoreEntry(other, { ...entry, foodId: secret.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("restore rejects impossible amounts and still restores a real row", async () => {
    const ctx = await createTestUser(db);
    const food = await createTestFood(db);
    const entry = await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: food.id,
      servingId: null,
      quantity: 1,
    });
    await deleteEntry(ctx, entry.id);

    await expect(restoreEntry(ctx, { ...entry, quantity: -1 })).rejects.toMatchObject({ name: "ZodError" });
    await restoreEntry(ctx, entry);
    expect(await reload(entry.id)).toMatchObject({ kcal: entry.kcal, sortOrder: entry.sortOrder });
  });
});

describe("barcodes of private foods", () => {
  const code = "4006381333931";

  it("are only found by their owner", async () => {
    const owner = await createTestUser(db);
    const other = await createTestUser(db);
    const secret = await createUserFood(owner, { ...customFood, barcode: code });

    expect((await lookupBarcode(owner, code)).foodId).toBe(secret.id);
    expect((await searchFoods(owner, code)).items.map((i) => i.id)).toEqual([secret.id]);
    expect((await lookupBarcode(other, code)).foodId).toBeNull();
    expect((await searchFoods(other, code)).items).toEqual([]);
  });
});
