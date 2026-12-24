import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/create";
import { foodUsage, mealEntries } from "@/server/db/schema";
import { addEntry } from "@/server/services/logging";
import { getDaySummary } from "@/server/services/nutrition";
import { createTestDb, createTestUser } from "@/test/db";
import { createTestFood, type TestFood } from "@/test/factories";
import { chooseForFood, logQuickEntry, resolveQuickEntry, undoQuickEntry } from "./index";

let db: Db;
let egg: TestFood;
let oats: TestFood;
let branded: TestFood;

const DATE = "2026-03-02";

const serving = (label: string, unit: string, grams: number) => ({
  label,
  unit,
  grams,
  amount: 1,
  isDefault: true,
});

beforeAll(async () => {
  db = await createTestDb();
  egg = await createTestFood(db, {
    name: "Hühnerei",
    kcal: 143,
    servings: [serving("1 Ei (M)", "piece", 50)],
  });
  oats = await createTestFood(db, {
    name: "Haferflocken",
    kcal: 372,
    servings: [serving("1 Portion", "serving", 40)],
  });
  await createTestFood(db, {
    name: "Banane",
    kcal: 89,
    servings: [serving("1 Stück (mittel)", "piece", 120)],
  });
  await createTestFood(db, { name: "Spaghetti mit Tomatensauce", kcal: 104 });
  await createTestFood(db, { name: "Nudeln (gekocht)", kcal: 158 });
  await createTestFood(db, { name: "Tomatensauce (Pasta)", kcal: 50 });
  branded = await createTestFood(db, {
    source: "off",
    name: "Haferflocken zart",
    brandName: "Kölln",
    kcal: 368,
  });
});

describe("resolveQuickEntry", () => {
  it("matches items, picks servings and computes nutrients", async () => {
    const ctx = await createTestUser(db);
    const { items } = await resolveQuickEntry(ctx, "2 Eier, 80 g Haferflocken und eine Banane");

    expect(items.map((i) => i.match?.food.name)).toEqual(["Hühnerei", "Haferflocken", "Banane"]);
    expect(items[0].match).toMatchObject({ quantity: 2, grams: 100, confidence: "high", assumptions: [] });
    expect(items[0].match!.nutrients.kcal).toBeCloseTo(143);
    expect(items[1].match).toMatchObject({ servingId: null, quantity: 0.8, grams: 80 });
  });

  it("runs the full search for what the basics cannot answer", async () => {
    const ctx = await createTestUser(db);
    const [item] = (await resolveQuickEntry(ctx, "60 g Kölln Haferflocken")).items;
    expect(item.match!.food.id).toBe(branded.id);
  });

  it("keeps unknown items visible", async () => {
    const ctx = await createTestUser(db);
    const { items } = await resolveQuickEntry(ctx, "Xylophonsuppe, 123, eine Banane");
    expect(items.map((i) => [i.raw, i.match?.food.name ?? null])).toEqual([
      ["Xylophonsuppe", null],
      ["123", null],
      ["eine Banane", "Banane"],
    ]);
  });

  it("keeps a known dish whole and splits an unknown one", async () => {
    const ctx = await createTestUser(db);
    const known = await resolveQuickEntry(ctx, "Spaghetti mit Tomatensauce");
    expect(known.items.map((i) => i.match?.food.name)).toEqual(["Spaghetti mit Tomatensauce"]);
    const split = await resolveQuickEntry(ctx, "Nudeln mit Tomatensauce");
    expect(split.items.map((i) => i.match?.food.name)).toEqual(["Nudeln (gekocht)", "Tomatensauce (Pasta)"]);
  });

  it("prefers the user's own history and repeats the last portion", async () => {
    const ctx = await createTestUser(db);
    await addEntry(ctx, {
      date: DATE,
      mealId: ctx.mealIds.breakfast,
      foodId: branded.id,
      servingId: null,
      quantity: 0.6,
    });
    const [item] = (await resolveQuickEntry(ctx, "Haferflocken")).items;
    expect(item.match).toMatchObject({ fromHistory: true, grams: 60, confidence: "high" });
    expect(item.match!.food.id).toBe(branded.id);
    expect(item.match!.assumptions).toContain("Menge wie beim letzten Mal");
    expect(item.alternatives.map((a) => a.food.id)).toContain(oats.id);
  });

  it("finds own foods but never another user's", async () => {
    const owner = await createTestUser(db);
    const other = await createTestUser(db);
    const own = await createTestFood(db, {
      source: "user",
      ownerUserId: owner.userId,
      visibility: "private",
      name: "Omas Grießbrei",
    });
    expect((await resolveQuickEntry(owner, "Omas Grießbrei")).items[0].match?.food.id).toBe(own.id);
    expect((await resolveQuickEntry(other, "Omas Grießbrei")).items[0].match).toBeNull();
    await expect(
      chooseForFood(other, own.id, (await resolveQuickEntry(other, "Brei")).items[0].parsed),
    ).rejects.toThrow(/Lebensmittel/);
  });

  it("applies the typed amount to a hand-picked food", async () => {
    const ctx = await createTestUser(db);
    const [item] = (await resolveQuickEntry(ctx, "3 Dingsbums")).items;
    const choice = await chooseForFood(ctx, egg.id, item.parsed);
    expect(choice).toMatchObject({ quantity: 3, grams: 150 });
    expect(choice.nutrients.kcal).toBeCloseTo(214.5);
  });

  it("rejects empty and oversized text", async () => {
    const ctx = await createTestUser(db);
    await expect(resolveQuickEntry(ctx, "   ")).rejects.toThrow();
    await expect(resolveQuickEntry(ctx, "a".repeat(1001))).rejects.toThrow();
  });
});

describe("logQuickEntry / undoQuickEntry", () => {
  const entries = (userId: string) => db.select().from(mealEntries).where(eq(mealEntries.userId, userId));

  async function reviewed() {
    const ctx = await createTestUser(db);
    const { items } = await resolveQuickEntry(ctx, "2 Eier, 80 g Haferflocken");
    const lines = items.map((i) => ({
      foodId: i.match!.food.id,
      servingId: i.match!.servingId,
      quantity: i.match!.quantity,
    }));
    return { ctx, items, lines };
  }

  it("logs the whole list with the previewed values and undoes it", async () => {
    const { ctx, items, lines } = await reviewed();
    const { entryIds } = await logQuickEntry(ctx, { date: DATE, mealId: ctx.mealIds.lunch, items: lines });

    expect(entryIds).toHaveLength(2);
    const day = await getDaySummary(ctx, DATE);
    expect(day.consumed.kcal).toBeCloseTo(items.reduce((sum, i) => sum + i.match!.nutrients.kcal, 0));
    const rows = (await entries(ctx.userId)).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(rows.map((r) => r.foodName)).toEqual(["Hühnerei", "Haferflocken"]);

    expect(await undoQuickEntry(ctx, entryIds)).toEqual({ removed: 2 });
    expect(await entries(ctx.userId)).toHaveLength(0);
    expect(await undoQuickEntry(ctx, entryIds)).toEqual({ removed: 0 });
  });

  it("writes nothing when one line fails", async () => {
    const { ctx, lines } = await reviewed();
    const broken = [lines[0], { ...lines[1], servingId: lines[0].servingId }];
    await expect(
      logQuickEntry(ctx, { date: DATE, mealId: ctx.mealIds.lunch, items: broken }),
    ).rejects.toThrow(/Portion/);
    expect(await entries(ctx.userId)).toHaveLength(0);
    expect(await db.select().from(foodUsage).where(eq(foodUsage.userId, ctx.userId))).toHaveLength(0);
  });

  it("enforces ownership of meal, food and entries", async () => {
    const { ctx, lines } = await reviewed();
    const other = await createTestUser(db);
    await expect(
      logQuickEntry(ctx, { date: DATE, mealId: other.mealIds.lunch, items: lines }),
    ).rejects.toThrow(/Mahlzeit/);
    const { entryIds } = await logQuickEntry(ctx, { date: DATE, mealId: ctx.mealIds.lunch, items: lines });
    expect(await undoQuickEntry(other, entryIds)).toEqual({ removed: 0 });
    expect(await entries(ctx.userId)).toHaveLength(2);
    await expect(logQuickEntry(ctx, { date: DATE, mealId: ctx.mealIds.lunch, items: [] })).rejects.toThrow();
  });
});
