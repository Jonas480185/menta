import { beforeAll, describe, expect, it } from "vitest";
import { count, eq } from "drizzle-orm";
import { createTestDb } from "../../../src/test/db";
import type { Db } from "../../../src/server/db/create";
import {
  activities,
  favoriteFoods,
  mealEntries,
  recipes,
  user,
  waterEntries,
  weightEntries,
} from "../../../src/server/db/schema";
import type { ServiceContext } from "../../../src/server/context";
import { getEnergyBalance } from "../../../src/server/services/energy-balance";
import { getDaySummary } from "../../../src/server/services/nutrition";
import { todayInTimezone } from "../../../src/lib/dates";
import { seedFoods } from "../../food/seed-foods";
import { DEMO_DAYS, DEMO_EMAIL, PANTRY_SIZE, demoDataStep } from "./03-demo-data";

let db: Db;
let ctx: ServiceContext;
const today = todayInTimezone("Europe/Berlin");
const run = () => demoDataStep.run({ db, log: () => {} });

const counts = async () =>
  Promise.all(
    [mealEntries, waterEntries, weightEntries, activities, favoriteFoods, recipes].map(async (table) => {
      const [row] = await db.select({ n: count() }).from(table);
      return row.n;
    }),
  );

beforeAll(async () => {
  db = await createTestDb();
  await seedFoods(db, { only: ["curated"], log: () => {} });
  await run();
  const [u] = await db.select().from(user).where(eq(user.email, DEMO_EMAIL));
  ctx = { db, userId: u.id, timezone: "Europe/Berlin" };
}, 300_000);

describe("demo data", () => {
  it("covers twelve weeks with a few gaps, recipes and favorites", async () => {
    const logged = await db.selectDistinct({ date: mealEntries.date }).from(mealEntries);
    expect(logged.length).toBeGreaterThanOrEqual(DEMO_DAYS - 8);
    expect(logged.length).toBeLessThan(DEMO_DAYS);
    const [, , , , favorites, recipeCount] = await counts();
    expect(recipeCount).toBe(3);
    expect(favorites).toBe(6);
  });

  it("finds every food it plans with", async () => {
    const lines: string[] = [];
    await demoDataStep.run({ db, log: (m) => lines.push(m) });
    const names = new Set(
      (await db.selectDistinct({ name: mealEntries.foodName }).from(mealEntries)).map((r) => r.name),
    );
    for (const name of ["Overnight Oats mit Beeren", "Linsen-Bolognese", "Hähnchen-Reis-Pfanne"])
      expect(names).toContain(name);
    expect(lines.join()).toContain(`${PANTRY_SIZE} foods and recipes`);
  });

  it("leaves today partly logged", async () => {
    const day = await getDaySummary(ctx, today);
    expect(day.entryCount).toBeGreaterThan(3);
    expect(day.meals.find((m) => m.meal.name === "Abendessen")?.entries).toHaveLength(0);
    expect(day.consumed.kcal).toBeGreaterThan(800);
    expect(day.consumed.kcal).toBeLessThan(1900);
  });

  it("gives the expenditure estimate something to say", async () => {
    const report = await getEnergyBalance(ctx, { today });
    expect(report.estimate).toMatchObject({ status: "ok" });
    if (report.estimate.status !== "ok") return;
    expect(Math.abs(report.estimate.expenditureKcal - 2850)).toBeLessThan(200);
    expect(report.estimate.incompleteDates).toHaveLength(1);
    expect(report.suggestion.status).toBe("available");
  });

  it("adds nothing when run again", async () => {
    const before = await counts();
    await run();
    expect(await counts()).toEqual(before);
  });
});
