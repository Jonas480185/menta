import { and, eq, inArray, sql } from "drizzle-orm";
import type { SeedStep } from "./types";
import { createAuth } from "../../../src/server/auth/auth";
import {
  activities,
  dailyNutrition,
  favoriteFoods,
  foods,
  foodServings,
  foodUsage,
  mealEntries,
  meals,
  recipes,
  user,
  userProfiles,
  waterEntries,
  weightEntries,
} from "../../../src/server/db/schema";
import { getMetActivity, estimateActivityKcal } from "../../../src/domain/activity";
import { computeEntryNutrients } from "../../../src/domain/nutrition";
import { addDays, isoWeekday, todayInTimezone, type IsoDate } from "../../../src/lib/dates";
import { completeOnboarding } from "../../../src/server/services/onboarding";
import { getDefaultGoalProfile } from "../../../src/server/services/goals";
import { createRecipe } from "../../../src/server/services/recipes";
import { recalculateAndStore } from "../../../src/server/services/calories";
import { manualStepsExternalId } from "../../../src/server/services/activity/steps";
import { evaluateAchievements } from "../../../src/server/services/engagement";
import type { ServiceContext } from "../../../src/server/context";

export const DEMO_EMAIL = "demo@menta.app";
export const DEMO_PASSWORD = "menta-demo-2026";

/** Twelve weeks: enough for trends, weekly reviews and suggestions from habits. */
export const DEMO_DAYS = 84;

/**
 * The fictional person behind the data. Their real expenditure is higher than the formula
 * assumes, so the adaptive estimate has something to say.
 */
const PERSON = { startWeightKg: 86.6, targetWeightKg: 78, expenditureKcal: 2850 } as const;

/** Days (counted back from today) without any diary, and one that was abandoned after breakfast. */
const MISSING_DAYS = new Set([11, 26, 27, 45, 63]);
const UNFINISHED_DAY = 17;

// ── What this person eats ───────────────────────────────────────────────────

/** [food or recipe name, serving label, quantity]. Amounts given per "100 g" are scaled per day. */
type Item = [string, string, number];

const BREAKFASTS: Item[][] = [
  [
    ["Haferflocken", "100 g", 0.7],
    ["Skyr natur", "1 Becher", 1],
    ["Banane", "1 Stück (mittel)", 1],
    ["Walnüsse", "100 g", 0.15],
  ],
  [
    ["Overnight Oats mit Beeren", "1 Portion", 1],
    ["Banane", "1 Stück (mittel)", 1],
  ],
  [
    ["Vollkornbrot", "1 Scheibe", 2],
    ["Hühnerei", "1 Ei (M)", 2],
    ["Butter", "1 TL", 2],
    ["Tomate", "1 Stück (mittel)", 1],
  ],
  [
    ["Magerquark", "100 g", 2.5],
    ["Heidelbeeren", "1 Schale", 1],
    ["Haferflocken", "100 g", 0.4],
    ["Honig", "1 TL", 1],
  ],
];

const LUNCHES: Item[][] = [
  [
    ["Hähnchen-Reis-Pfanne", "1 Portion", 1],
    ["Griechischer Joghurt 10 %", "1 EL", 3],
  ],
  [
    ["Hähnchenbrust, gebraten", "100 g", 1.6],
    ["Reis, weiß (gekocht)", "100 g", 2],
    ["Brokkoli", "1 Portion", 1],
    ["Olivenöl", "1 EL", 1],
  ],
  [
    ["Linsen-Bolognese", "1 Portion", 1],
    ["Nudeln (gekocht)", "100 g", 2],
  ],
  [
    ["Vollkornbrot", "1 Scheibe", 3],
    ["Thunfisch im eigenen Saft (Dose)", "1 Dose (abgetropft)", 1],
    ["Gouda", "1 Scheibe", 2],
    ["Paprika, rot", "1 Stück", 1],
  ],
];

const DINNERS: Item[][] = [
  [
    ["Lachs, gebraten", "1 Filet", 1.5],
    ["Kartoffel, roh", "100 g", 2.5],
    ["Brokkoli", "1 Portion", 1],
    ["Olivenöl", "1 EL", 1],
  ],
  [
    ["Linsen-Bolognese", "1 Portion", 1],
    ["Nudeln (gekocht)", "100 g", 2.2],
    ["Gouda", "1 Scheibe", 1],
  ],
  [
    ["Tofu (natur)", "1 Packung", 1],
    ["Reis, weiß (gekocht)", "100 g", 1.8],
    ["Paprika, rot", "1 Stück", 1],
    ["Zucchini", "1 Stück", 1],
    ["Olivenöl", "1 EL", 1.5],
  ],
  [
    ["Vollkornbrot", "1 Scheibe", 3],
    ["Mozzarella light", "1 Kugel", 1],
    ["Tomate", "1 Stück (mittel)", 2],
    ["Avocado", "½ Stück", 1],
  ],
  [["Hähnchen-Reis-Pfanne", "1 Portion", 1]],
];

const WEEKEND_DINNERS: Item[][] = [
  [
    ["Pizza Margherita (TK)", "1 Pizza", 1],
    ["Bier (Pils)", "1 Flasche (0,33 l)", 1],
  ],
  [
    ["Kartoffelgratin", "100 g", 3],
    ["Hähnchenbrust, gebraten", "100 g", 1.5],
  ],
  ...DINNERS.slice(0, 2),
];

const SNACKS: Item[][] = [
  [
    ["Apfel", "1 Stück (mittel)", 1],
    ["Mandeln", "1 Handvoll", 1],
  ],
  [
    ["Magerquark", "100 g", 2],
    ["Heidelbeeren", "1 Handvoll", 1],
  ],
  [
    ["Zartbitterschokolade 70–85 %", "1 Rippe", 2],
    ["Kaffee, schwarz", "1 Tasse", 1],
    ["Vollmilch 3,5 %", "1 Schuss", 1],
  ],
  [
    ["Skyr natur", "1 Becher", 1],
    ["Banane", "1 Stück (mittel)", 1],
  ],
  [
    ["Hüttenkäse", "1 Becher", 1],
    ["Reiswaffeln", "1 Stück", 3],
  ],
];

const RECIPES: { name: string; description: string; servings: number; ingredients: [string, number][] }[] = [
  {
    name: "Overnight Oats mit Beeren",
    description: "Am Abend angerührt, morgens fertig.",
    servings: 3,
    ingredients: [
      ["Haferflocken", 180],
      ["Skyr natur", 300],
      ["Vollmilch 3,5 %", 250],
      ["Heidelbeeren", 150],
      ["Honig", 24],
    ],
  },
  {
    name: "Linsen-Bolognese",
    description: "Reicht für vier Portionen, lässt sich gut einfrieren.",
    servings: 4,
    ingredients: [
      ["Linsen (roh)", 240],
      ["Passierte Tomaten", 700],
      ["Zwiebel", 110],
      ["Karotte (Möhre)", 160],
      ["Olivenöl", 20],
    ],
  },
  {
    name: "Hähnchen-Reis-Pfanne",
    description: "Meal Prep für die Arbeitswoche.",
    servings: 4,
    ingredients: [
      ["Hähnchenbrust, gebraten", 600],
      ["Reis, weiß (gekocht)", 800],
      ["Paprika, rot", 320],
      ["Zucchini", 400],
      ["Olivenöl", 30],
    ],
  },
];

const FAVORITES = [
  "Skyr natur",
  "Haferflocken",
  "Hähnchenbrust, gebraten",
  "Banane",
  "Overnight Oats mit Beeren",
  "Linsen-Bolognese",
];

/** Curated foods by name; recipe names are resolved separately. */
const FOOD_NAMES = [
  ...new Set([
    ...[...BREAKFASTS, ...LUNCHES, ...DINNERS, ...WEEKEND_DINNERS, ...SNACKS].flat().map(([name]) => name),
    ...RECIPES.flatMap((r) => r.ingredients.map(([name]) => name)),
  ]),
].filter((name) => !RECIPES.some((r) => r.name === name));

/** [MET key, minutes] per ISO weekday: two strength sessions, one run, a weekend ride now and then. */
const TRAINING: Partial<Record<number, [string, number]>> = {
  1: ["strength_moderate", 55],
  3: ["running_10", 35],
  5: ["strength_moderate", 60],
  7: ["cycling_leisure", 70],
};

export const PANTRY_SIZE = FOOD_NAMES.length + RECIPES.length;

// ── Deterministic variation ─────────────────────────────────────────────────

/** Repeatable pseudo-random numbers in [0, 1) for one (day, purpose), so reruns agree. */
function noise(day: number, purpose: number): number {
  let h = Math.imul(day + 1, 0x9e3779b1) ^ Math.imul(purpose + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const gaussian = (day: number, purpose: number) =>
  Math.sqrt(-2 * Math.log(1 - noise(day, purpose))) * Math.cos(2 * Math.PI * noise(day, purpose + 1000));

const pick = <T>(list: readonly T[], day: number, purpose: number): T =>
  list[Math.floor(noise(day, purpose) * list.length)];

// ── Building the rows ───────────────────────────────────────────────────────

type FoodRow = typeof foods.$inferSelect;
type ServingRow = typeof foodServings.$inferSelect;
interface Pantry {
  food: FoodRow;
  servings: ServingRow[];
  recipeId: string | null;
}

interface PlannedEntry {
  mealIndex: number;
  item: Pantry;
  serving: ServingRow | null;
  quantity: number;
}

function planned(pantry: Map<string, Pantry>, mealIndex: number, items: Item[]): PlannedEntry[] {
  return items.flatMap(([name, label, quantity]) => {
    const item = pantry.get(name);
    if (!item) return [];
    const serving =
      item.servings.find((s) => s.label === label) ?? item.servings.find((s) => s.isDefault) ?? null;
    return [{ mealIndex, item, serving, quantity }];
  });
}

const kcalOf = (e: PlannedEntry) => (e.item.food.kcal * (e.serving?.grams ?? 100) * e.quantity) / 100;

/** One day of food, with the weighed amounts adjusted so the day lands near what was intended. */
function planDay(pantry: Map<string, Pantry>, day: number, date: IsoDate): PlannedEntry[] {
  const weekend = isoWeekday(date) >= 6;
  const isToday = day === 0;
  const entries = [
    ...planned(pantry, 0, pick(BREAKFASTS, day, 1)),
    ...planned(pantry, 1, pick(LUNCHES, day, 2)),
    ...(isToday ? [] : planned(pantry, 2, pick(weekend ? WEEKEND_DINNERS : DINNERS, day, 3))),
    ...planned(pantry, 3, pick(SNACKS, day, 4)),
  ];
  if (day === UNFINISHED_DAY) return entries.filter((e) => e.mealIndex === 0).slice(0, 2);
  if (isToday) return entries;

  const intended = 2250 + (weekend ? 280 : -110) + 140 * gaussian(day, 5);
  const weighed = entries.filter((e) => e.serving?.label === "100 g");
  const weighedKcal = weighed.reduce((a, e) => a + kcalOf(e), 0);
  const fixedKcal = entries.reduce((a, e) => a + kcalOf(e), 0) - weighedKcal;
  const factor = weighedKcal > 0 ? Math.min(1.5, Math.max(0.6, (intended - fixedKcal) / weighedKcal)) : 1;
  // Kitchen scale precision: 5 g.
  for (const e of weighed) e.quantity = Math.round(e.quantity * factor * 20) / 20;
  return entries;
}

const MEAL_HOURS = [6, 11, 17, 14];

function loggedAt(date: IsoDate, hourUtc: number, minute: number, now: Date): Date {
  const at = new Date(`${date}T${String(hourUtc).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  return at > now ? now : at;
}

async function insertInChunks<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  // Stays well below the bind parameter limit of a single statement.
  for (let i = 0; i < rows.length; i += 500) await insert(rows.slice(i, i + 500));
}

// ── Setup of the account, pantry and recipes ────────────────────────────────

async function demoUser(db: ServiceContext["db"]) {
  const find = async () => (await db.select().from(user).where(eq(user.email, DEMO_EMAIL)))[0];
  const existing = await find();
  if (existing) return existing;
  const auth = createAuth(db, {
    secret: "seed-secret-seed-secret-seed-secret-00",
    baseURL: "http://localhost:3000",
    nextCookies: false,
  });
  await auth.api.signUpEmail({ body: { email: DEMO_EMAIL, password: DEMO_PASSWORD, name: "Demo" } });
  return find();
}

async function onboardOnce(ctx: ServiceContext) {
  const [profile] = await ctx.db.select().from(userProfiles).where(eq(userProfiles.userId, ctx.userId));
  if (profile?.onboardingCompletedAt) return;
  await completeOnboarding(ctx, {
    sex: "male",
    birthDate: "1993-05-12",
    heightCm: 180,
    weightKg: PERSON.startWeightKg,
    targetWeightKg: PERSON.targetWeightKg,
    activityLevel: "moderate",
    goalType: "lose",
    goalPace: "moderate",
    calorieTarget: 2200,
    calorieSource: "manual",
    macroMode: "grams",
    grams: { proteinG: 160, fatG: 70 },
  });
}

/** Curated foods plus the demo recipes, keyed by name. */
async function stockPantry(ctx: ServiceContext): Promise<Map<string, Pantry>> {
  const curated = await ctx.db
    .select()
    .from(foods)
    .where(and(eq(foods.source, "curated"), inArray(foods.name, FOOD_NAMES)));
  const idByName = new Map(curated.map((f) => [f.name, f.id]));

  const existing = await ctx.db.select().from(recipes).where(eq(recipes.userId, ctx.userId));
  for (const recipe of RECIPES) {
    if (existing.some((r) => r.name === recipe.name)) continue;
    const ingredients = recipe.ingredients.flatMap(([name, grams]) => {
      const foodId = idByName.get(name);
      return foodId ? [{ foodId, servingId: null, quantity: grams }] : [];
    });
    if (ingredients.length !== recipe.ingredients.length) continue;
    await createRecipe(ctx, {
      name: recipe.name,
      description: recipe.description,
      servings: recipe.servings,
      totalWeightG: null,
      ingredients,
    });
  }

  const own = await ctx.db
    .select({ food: foods, recipeId: recipes.id })
    .from(recipes)
    .innerJoin(foods, eq(foods.id, recipes.foodId))
    .where(eq(recipes.userId, ctx.userId));
  const all = [...curated.map((food) => ({ food, recipeId: null as string | null })), ...own];
  const servings = all.length
    ? await ctx.db
        .select()
        .from(foodServings)
        .where(
          inArray(
            foodServings.foodId,
            all.map((a) => a.food.id),
          ),
        )
    : [];
  return new Map(
    all.map((a) => [a.food.name, { ...a, servings: servings.filter((s) => s.foodId === a.food.id) }]),
  );
}

// ── The step ────────────────────────────────────────────────────────────────

/**
 * Demo account (demo@menta.app / menta-demo-2026) with twelve weeks of diary, weight, water and
 * activity, recipes and favorites. Idempotent: each kind of data is only added to days that have
 * none of it, and rows are written in bulk.
 */
export const demoDataStep: SeedStep = {
  name: "demo-data",
  description: `demo user with ${DEMO_DAYS} days of sample diary`,
  async run({ db, log }) {
    const u = await demoUser(db);
    const ctx: ServiceContext = { db, userId: u.id, timezone: "Europe/Berlin" };
    const now = new Date();
    const today = todayInTimezone(ctx.timezone, now);

    await onboardOnce(ctx);
    const pantry = await stockPantry(ctx);
    const mealRows = await db.select().from(meals).where(eq(meals.userId, u.id)).orderBy(meals.sortOrder);
    const goal = await getDefaultGoalProfile(ctx);

    const datesWith = async (table: typeof mealEntries | typeof waterEntries | typeof activities) =>
      new Set(
        (await db.selectDistinct({ date: table.date }).from(table).where(eq(table.userId, u.id))).map(
          (r) => r.date,
        ),
      );
    const [fed, watered, moved] = await Promise.all([
      datesWith(mealEntries),
      datesWith(waterEntries),
      datesWith(activities),
    ]);
    const firstRun = fed.size === 0;

    const entryRows: (typeof mealEntries.$inferInsert)[] = [];
    const targetRows: (typeof dailyNutrition.$inferInsert)[] = [];
    const weightRows: (typeof weightEntries.$inferInsert)[] = [];
    const waterRows: (typeof waterEntries.$inferInsert)[] = [];
    const activityRows: (typeof activities.$inferInsert)[] = [];
    const usage = new Map<string, typeof foodUsage.$inferInsert>();

    let trueWeightKg: number = PERSON.startWeightKg;
    let waterWeightKg = 0;
    for (let day = DEMO_DAYS - 1; day >= 0; day--) {
      const date = addDays(today, -day);
      const missing = MISSING_DAYS.has(day);
      const entries = planDay(pantry, day, date);
      const kcal = entries.reduce((a, e) => a + kcalOf(e), 0);

      // Morning weigh-in: yesterday's balance plus water that drifts over a few days.
      waterWeightKg = 0.45 * waterWeightKg + 0.3 * gaussian(day, 6);
      if (day === 0 || day === DEMO_DAYS - 1 || noise(day, 7) < 0.74) {
        weightRows.push({
          userId: u.id,
          date,
          weightKg: Math.round((trueWeightKg + waterWeightKg) * 10) / 10,
        });
      }
      // Today is still running; unlogged days were still lived, so the body keeps its balance.
      const eaten = missing || day === 0 || day === UNFINISHED_DAY ? 2350 : kcal;
      trueWeightKg += (eaten - PERSON.expenditureKcal) / 7700;
      if (missing) continue;

      if (!fed.has(date) && goal) {
        const position = new Map<number, number>();
        for (const e of entries) {
          const meal = mealRows[e.mealIndex];
          if (!meal) continue;
          const servingGrams = e.serving?.grams ?? 100;
          const { grams, totals } = computeEntryNutrients({
            per100: e.item.food,
            servingGrams,
            quantity: e.quantity,
          });
          const sortOrder = position.get(e.mealIndex) ?? 0;
          position.set(e.mealIndex, sortOrder + 1);
          const at = loggedAt(date, MEAL_HOURS[e.mealIndex], 10 + sortOrder * 2, now);
          entryRows.push({
            ...totals,
            userId: u.id,
            date,
            mealId: meal.id,
            foodId: e.item.food.id,
            recipeId: e.item.recipeId,
            servingId: e.serving?.id ?? null,
            foodName: e.item.food.name,
            brandName: e.item.food.brandName,
            servingLabel: e.serving?.label ?? "100 g",
            servingGrams,
            quantity: e.quantity,
            grams,
            sortOrder,
            loggedAt: at,
          });
          usage.set(e.item.food.id, {
            userId: u.id,
            foodId: e.item.food.id,
            useCount: (usage.get(e.item.food.id)?.useCount ?? 0) + 1,
            lastUsedAt: at,
            lastServingId: e.serving?.id ?? null,
            lastQuantity: e.quantity,
            lastMealId: meal.id,
          });
        }
        targetRows.push({
          userId: u.id,
          date,
          goalProfileId: goal.id,
          targetCalories: goal.calorieTarget,
          targetProteinG: goal.proteinG,
          targetCarbsG: goal.carbsG,
          targetFatG: goal.fatG,
          targetFiberG: goal.fiberG,
        });
      }

      if (!watered.has(date)) {
        const glasses = day === 0 ? 3 : 4 + Math.floor(noise(day, 8) * 5);
        for (let i = 0; i < glasses; i++) {
          waterRows.push({
            userId: u.id,
            date,
            amountMl: pick([250, 250, 330, 500], day, 20 + i),
            loggedAt: loggedAt(date, 6 + i, 40, now),
          });
        }
      }

      if (!moved.has(date)) {
        activityRows.push({
          userId: u.id,
          date,
          type: "steps",
          name: "Schritte",
          steps: day === 0 ? 4200 : Math.round((8200 + 2200 * gaussian(day, 9)) / 10) * 10,
          externalId: manualStepsExternalId(date),
        });
        const session = TRAINING[isoWeekday(date)];
        const met = session && day > 0 && noise(day, 10) < 0.8 ? getMetActivity(session[0]) : undefined;
        if (session && met) {
          const durationMin = session[1] + Math.round(gaussian(day, 11) * 2) * 5;
          activityRows.push({
            userId: u.id,
            date,
            type: met.type,
            name: met.name,
            durationMin,
            caloriesBurned: Math.round(
              estimateActivityKcal({ met: met.met, weightKg: trueWeightKg, durationMin }),
            ),
            details: {
              metKey: met.key,
              met: met.met,
              kcalEstimated: true,
              weightKg: Math.round(trueWeightKg),
            },
          });
        }
      }
    }

    await db.transaction(async (tx) => {
      await insertInChunks(entryRows, (rows) => tx.insert(mealEntries).values(rows));
      await insertInChunks(targetRows, (rows) =>
        tx.insert(dailyNutrition).values(rows).onConflictDoNothing(),
      );
      await insertInChunks(waterRows, (rows) => tx.insert(waterEntries).values(rows));
      await insertInChunks(activityRows, (rows) => tx.insert(activities).values(rows).onConflictDoNothing());
      const weighIns = tx.insert(weightEntries).values(weightRows);
      // On the first run today's row already exists from onboarding and holds the start weight.
      await (firstRun
        ? weighIns.onConflictDoUpdate({
            target: [weightEntries.userId, weightEntries.date],
            set: { weightKg: sql`excluded.weight_kg` },
          })
        : weighIns.onConflictDoNothing());
      if (usage.size) {
        await tx
          .insert(foodUsage)
          .values([...usage.values()])
          .onConflictDoUpdate({
            target: [foodUsage.userId, foodUsage.foodId],
            set: {
              useCount: sql`${foodUsage.useCount} + excluded.use_count`,
              lastUsedAt: sql`excluded.last_used_at`,
            },
          });
      }
      const favorites = FAVORITES.flatMap((name) => {
        const item = pantry.get(name);
        return item ? [{ userId: u.id, foodId: item.food.id }] : [];
      });
      // Only once: visitors of the public demo may remove favorites.
      if (firstRun && favorites.length)
        await tx.insert(favoriteFoods).values(favorites).onConflictDoNothing();
    });

    // The formula values follow the current weight, not the one from the first day.
    await recalculateAndStore(ctx);
    const unlocked = await evaluateAchievements(ctx);
    log(
      `demo user ${DEMO_EMAIL} / ${DEMO_PASSWORD}: ${targetRows.length} days and ${entryRows.length} entries added ` +
        `(${pantry.size} foods and recipes), ${unlocked.length} achievements unlocked`,
    );
  },
};
