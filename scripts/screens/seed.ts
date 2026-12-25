/**
 * Seeds the throwaway database of the screenshot tool with fictional accounts, one per
 * situation the UI has to handle. Runs as its own process (PGlite allows one per data dir).
 *
 *   tsx --require ./scripts/server-only-stub.cjs scripts/screens/seed.ts <dataDir> <fixtures.json>
 */
import { writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { createAuth, type Auth } from "../../src/server/auth/auth";
import { createDatabase, type Db } from "../../src/server/db/create";
import { foods, foodServings, meals, user, userProfiles } from "../../src/server/db/schema";
import type { ServiceContext } from "../../src/server/context";
import { addDays } from "../../src/lib/dates";
import { addActivity, setAddActivityCalories, setDailySteps } from "../../src/server/services/activity";
import { evaluateAchievements } from "../../src/server/services/engagement";
import { toggleFavorite } from "../../src/server/services/foods";
import { createDerivedGoalProfile, upsertDefaultGoalProfile } from "../../src/server/services/goals";
import { addEntry, createMeal, renameMeal } from "../../src/server/services/logging";
import { refreshTargetsFrom } from "../../src/server/services/nutrition";
import { completeOnboarding } from "../../src/server/services/onboarding";
import { createRecipe } from "../../src/server/services/recipes";
import { createUserFood } from "../../src/server/services/user-foods";
import { addWater } from "../../src/server/services/water";
import { upsertWeight } from "../../src/server/services/weight";
import { DEMO_EMAIL, DEMO_PASSWORD } from "../db/seed/03-demo-data";
import { runSeed, SEED_STEPS } from "../db/seed/index";
import { LOCAL_AUTH_SECRET } from "../lib/app-server";
import { SCREENS_TIMEZONE, SCREENS_TODAY } from "./clock";
import type { Fixtures, Persona, PersonaKey } from "./fixtures";

const TODAY = SCREENS_TODAY;
const PASSWORD = "screens-password-1";

/** meal slot (0 breakfast … 3 snacks), curated food, grams */
type Item = [slot: number, food: string, grams: number];

const BREAKFAST: Item[] = [
  [0, "Haferflocken", 70],
  [0, "Skyr natur", 200],
  [0, "Banane", 120],
];
const LUNCH: Item[] = [
  [1, "Hähnchenbrust, gebraten", 160],
  [1, "Reis, weiß (gekocht)", 220],
  [1, "Brokkoli", 150],
  [1, "Olivenöl", 10],
];
const DINNER: Item[] = [
  [2, "Vollkornbrot", 100],
  [2, "Gouda", 50],
  [2, "Tomate", 150],
  [2, "Hühnerei", 110],
];
const SNACKS: Item[] = [
  [3, "Apfel", 180],
  [3, "Magerquark", 250],
  [3, "Mandeln", 25],
];
const TREATS: Item[] = [
  [3, "Vollmilchschokolade", 80],
  [3, "Kartoffelchips", 60],
  [2, "Pizza Salami (TK)", 200],
];

interface Account {
  ctx: ServiceContext;
  persona: Persona;
  mealIds: string[];
}

let db: Db;
let auth: Auth;
const foodIds = new Map<string, string>();

function food(name: string): string {
  const found = foodIds.get(name);
  if (!found) throw new Error(`Curated food "${name}" not found: adjust scripts/screens/seed.ts`);
  return found;
}

function sessionCookie(headers: Headers): Persona["cookie"] {
  const raw = headers.getSetCookie().find((c) => c.includes("session_token="));
  if (!raw) throw new Error("No session cookie returned");
  const [pair] = raw.split(";");
  const at = pair.indexOf("=");
  return { name: pair.slice(0, at), value: pair.slice(at + 1) };
}

async function mealIdsOf(userId: string): Promise<string[]> {
  const rows = await db.select().from(meals).where(eq(meals.userId, userId)).orderBy(meals.sortOrder);
  return rows.map((m) => m.id);
}

async function account(key: PersonaKey, name: string, opts: { onboarded?: boolean } = {}): Promise<Account> {
  const email = `${key}@example.com`;
  const res = await auth.api.signUpEmail({ body: { email, password: PASSWORD, name }, asResponse: true });
  const cookie = sessionCookie(res.headers);
  const [u] = await db.select().from(user).where(eq(user.email, email));
  const ctx: ServiceContext = { db, userId: u.id, timezone: SCREENS_TIMEZONE };
  if (opts.onboarded !== false) {
    await completeOnboarding(ctx, {
      sex: "female",
      birthDate: "1992-09-04",
      heightCm: 172,
      weightKg: 74,
      targetWeightKg: 68,
      activityLevel: "moderate",
      goalType: "lose",
      goalPace: "moderate",
      calorieTarget: 2200,
      calorieSource: "manual",
      macroMode: "grams",
      grams: { proteinG: 140, fatG: 70 },
    });
  }
  return { ctx, persona: { cookie, ids: {} }, mealIds: await mealIdsOf(u.id) };
}

async function eat(a: Account, date: string, items: Item[], scale = 1): Promise<string[]> {
  const ids: string[] = [];
  for (const [slot, name, grams] of items) {
    const row = await addEntry(a.ctx, {
      date,
      mealId: a.mealIds[slot],
      foodId: food(name),
      servingId: null,
      quantity: Math.round(grams * scale) / 100,
    });
    ids.push(row.id);
  }
  return ids;
}

/** Past days with natural variation, gaps and a falling weight trend. */
async function history(a: Account, days: number, opts: { from?: number; gaps?: boolean } = {}) {
  for (let ago = days; ago >= (opts.from ?? 1); ago--) {
    const date = addDays(TODAY, -ago);
    if (opts.gaps !== false && ago % 11 === 6) continue;
    const scale = 0.85 + ((ago * 7) % 6) / 20;
    const dinner = ago % 3 === 0 ? DINNER : ago % 3 === 1 ? DINNER.slice(0, 3) : TREATS.slice(2);
    await eat(
      a,
      date,
      [...BREAKFAST, ...LUNCH, ...dinner, ...(ago % 4 === 0 ? TREATS.slice(0, 1) : SNACKS)],
      scale,
    );
    if (ago % 2 === 0) {
      const weightKg = Math.round((69.5 + ago * 0.025 + Math.sin(ago / 3) * 0.35) * 10) / 10;
      await upsertWeight(a.ctx, { date, weightKg: Math.min(weightKg, 84) });
    }
    await addWater(a.ctx, date, 1400 + ((ago * 250) % 1400));
  }
  // Onboarding recorded today's start weight; replace it so the trend ends without a jump.
  if ((opts.from ?? 1) === 1) await upsertWeight(a.ctx, { date: TODAY, weightKg: 69.4 });
}

async function main() {
  const [dataDir, out] = process.argv.slice(2);
  if (!dataDir || !out) throw new Error("usage: seed.ts <dataDir> <fixtures.json>");
  db = await createDatabase({ url: "", pgliteDataDir: dataDir, migrate: true });
  await runSeed(db, SEED_STEPS, { log: () => {} });
  auth = createAuth(db, { secret: LOCAL_AUTH_SECRET, baseURL: "http://localhost", nextCookies: false });
  for (const f of await db
    .select({ id: foods.id, name: foods.name })
    .from(foods)
    .where(eq(foods.source, "curated"))) {
    foodIds.set(f.name, f.id);
  }

  const fresh = await account("fresh", "Nele Frisch", { onboarded: false });
  const empty = await account("empty", "Nora Neu");

  const tiny = await account("tiny", "Timo Klein");
  await eat(tiny, TODAY, [...LUNCH, [3, "Kaffee, schwarz", 200]]);

  const partial = await account("partial", "Paula Winter");
  await history(partial, 9);
  [partial.persona.ids.entry] = await eat(partial, TODAY, [...BREAKFAST, ...LUNCH]);
  await addWater(partial.ctx, TODAY, 750);
  await toggleFavorite(partial.ctx, food("Skyr natur"));
  partial.persona.ids.food = food("Haferflocken");
  partial.persona.ids.banana = food("Banane");

  const active = await account("active", "Ali Bewegt");
  await eat(active, TODAY, [...BREAKFAST, ...LUNCH, ...DINNER]);
  await addActivity(active.ctx, { date: TODAY, metKey: "running_10", durationMin: 45 });

  // Counts activity toward the budget: today under it, yesterday untouched, a past day over, a plan.
  const counted = await account("counted", "Carla Rad");
  await setAddActivityCalories(counted.ctx, true);
  await history(counted, 6, { from: 3, gaps: false });
  await eat(counted, addDays(TODAY, -2), [...BREAKFAST, ...LUNCH, ...DINNER, ...TREATS]);
  await eat(counted, TODAY, [...BREAKFAST, ...LUNCH, ...DINNER, [3, "Apfel", 180], [3, "Mandeln", 25]]);
  await eat(counted, addDays(TODAY, 1), BREAKFAST);
  await addActivity(counted.ctx, {
    date: TODAY,
    metKey: "cycling_brisk",
    durationMin: 50,
    note: "Zur Arbeit",
  });
  await addWater(counted.ctx, TODAY, 500);
  await addWater(counted.ctx, TODAY, 330);
  await setDailySteps(counted.ctx, TODAY, 6_400);

  // For states that delete: every capture removes one of these, so no other persona changes.
  const scratch = await account("scratch", "Sina Probe");
  await eat(scratch, TODAY, [...BREAKFAST, ...Array<Item>(8).fill([3, "Apfel", 150])]);

  const full = await account("full", "Felix Sommer");
  await history(full, 6);
  await eat(full, TODAY, [...BREAKFAST, ...LUNCH, ...DINNER]);
  await eat(full, TODAY, SNACKS, 0.9);
  await addWater(full.ctx, TODAY, 2500);

  const over = await account("over", "Olga Herbst");
  await history(over, 6);
  await eat(over, TODAY, [...BREAKFAST, ...LUNCH, ...DINNER, ...TREATS]);

  // Six meals, a year of history, recipes, own foods, favorites, activity and day profiles.
  const many = await account("many", "Mats Frühling");
  for (const name of ["Zweites Frühstück", "Nach dem Sport"]) await createMeal(many.ctx, name);
  many.mealIds = await mealIdsOf(many.ctx.userId);
  await history(many, 200, { from: 8 });
  await history(many, 7, { gaps: false });
  [many.persona.ids.entry] = await eat(many, TODAY, [
    ...BREAKFAST,
    ...LUNCH,
    [2, "Lachs, gebraten", 120],
    [2, "Kartoffel, roh", 200],
    [3, "Apfel", 150],
    [3, "Walnüsse", 20],
    [4, "Vollkornbrot", 60],
    [4, "Kochschinken", 40],
    [5, "Magerquark", 200],
    [5, "Heidelbeeren", 80],
    [5, "Honig", 10],
  ]);
  for (const ml of [300, 500, 250, 400]) await addWater(many.ctx, TODAY, ml);
  await addActivity(many.ctx, { date: TODAY, metKey: "walking_brisk", durationMin: 35, note: "Heimweg" });
  await addActivity(many.ctx, { date: TODAY, metKey: "strength_moderate", durationMin: 50 });
  await addActivity(many.ctx, { date: TODAY, name: "Umzug geholfen", durationMin: 90, caloriesBurned: 310 });
  await setDailySteps(many.ctx, TODAY, 11_240);
  const ingredient = (name: string, grams: number) => ({
    foodId: food(name),
    servingId: null,
    quantity: grams,
  });
  const chili = await createRecipe(many.ctx, {
    name: "Chili mit Bohnen",
    description: "Großer Topf, reicht für vier Abende.",
    servings: 4,
    totalWeightG: null,
    ingredients: [
      ingredient("Rinderhackfleisch, mager (5 %)", 500),
      ingredient("Kidneybohnen (gekocht)", 400),
      ingredient("Passierte Tomaten", 500),
      ingredient("Zwiebel", 150),
      ingredient("Olivenöl", 20),
    ],
  });
  await createRecipe(many.ctx, {
    name: "Porridge mit Beeren",
    description: null,
    servings: 1,
    totalWeightG: null,
    ingredients: [
      ingredient("Haferflocken", 60),
      ingredient("Fettarme Milch 1,5 %", 250),
      ingredient("Himbeeren", 80),
    ],
  });
  await createRecipe(many.ctx, {
    name: "Linsensalat",
    description: "Zum Mitnehmen.",
    servings: 3,
    totalWeightG: 900,
    ingredients: [
      ingredient("Linsen (gekocht)", 500),
      ingredient("Feta", 150),
      ingredient("Salatgurke", 250),
    ],
  });
  many.persona.ids.recipe = chili.id;
  const bar = await createUserFood(many.ctx, {
    name: "Proteinriegel Kakao",
    brandName: "Kiosk am Eck",
    barcode: "4012345678901",
    servingLabel: "1 Riegel",
    servingGrams: 55,
    kcal: 205,
    proteinG: 20,
    carbsG: 18,
    fatG: 6,
    fiberG: 5,
    sugarG: 3,
  });
  many.persona.ids.ownFood = bar.id;
  many.persona.ids.food = food("Haferflocken");
  for (const name of ["Haferflocken", "Banane", "Magerquark", "Lachs, gebraten"]) {
    await toggleFavorite(many.ctx, food(name));
  }
  await createDerivedGoalProfile(many.ctx, { kind: "training", weekdays: [1, 3, 5] });
  await refreshTargetsFrom(many.ctx, TODAY);
  await evaluateAchievements(many.ctx);

  // Everything that can be long is long, to expose truncation and wrapping problems.
  const long = await account("long", "Maximiliane-Alexandra Freifrau von Wolkenstein-Trostburg");
  await renameMeal(long.ctx, long.mealIds[0], "Ausgedehntes Sonntagsfrühstück draußen");
  const longFood = await createUserFood(long.ctx, {
    name: "Knuspermüsli Schoko-Haselnuss mit gefriergetrockneten Himbeeren, extra proteinreich und ohne Zuckerzusatz",
    brandName: "Norddeutsche Vollkornmanufaktur Brinkmann & Söhne",
    servingLabel: "1 gehäufte Müslischale (etwa)",
    servingGrams: 85,
    kcal: 372,
    proteinG: 19,
    carbsG: 41,
    fatG: 14,
  });
  const compound = await createUserFood(long.ctx, {
    name: "Donaudampfschifffahrtsgesellschaftskapitänsfrühstücksplatte",
    servingLabel: "1 Platte",
    servingGrams: 420,
    kcal: 1180,
    proteinG: 52,
    carbsG: 96,
    fatG: 64,
  });
  for (const [mealIndex, foodId] of [
    [0, longFood.id],
    [1, compound.id],
    [1, food("Salzkartoffeln (gekocht, geschält)")],
  ] as const) {
    const [serving] = await db
      .select()
      .from(foodServings)
      .where(eq(foodServings.foodId, foodId))
      .orderBy(foodServings.sortOrder);
    const row = await addEntry(long.ctx, {
      date: TODAY,
      mealId: long.mealIds[mealIndex],
      foodId,
      servingId: serving?.id ?? null,
      quantity: 1,
    });
    long.persona.ids.entry ??= row.id;
  }
  await toggleFavorite(long.ctx, longFood.id);
  const longRecipe = await createRecipe(long.ctx, {
    name: "Ofengemüse mit Kichererbsen, Zitronen-Tahini-Sauce und gerösteten Kürbiskernen",
    description:
      "Alles auf ein Blech, bei 200 Grad etwa 35 Minuten rösten. Die Sauce erst kurz vor dem Servieren anrühren, sonst wird sie fest.",
    servings: 2.5,
    totalWeightG: null,
    ingredients: [
      ingredient("Kichererbsen (gekocht)", 400),
      ingredient("Butternut-Kürbis", 600),
      ingredient("Tahini (Sesammus)", 40),
      { foodId: longFood.id, servingId: null, quantity: 30 },
    ],
  });
  long.persona.ids.food = longFood.id;
  long.persona.ids.recipe = longRecipe.id;

  // The demo account of the public deployment (created by the seed steps above).
  const signIn = await auth.api.signInEmail({
    body: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
    asResponse: true,
  });
  const demo: Persona = { cookie: sessionCookie(signIn.headers), ids: {} };

  // A timezone no browser knows makes every page throw, which shows the real error boundary.
  const broken = await account("broken", "Bruno Fehler");
  await db
    .update(userProfiles)
    .set({ timezone: "Europe/Nirgendwo" })
    .where(eq(userProfiles.userId, broken.ctx.userId));

  // Six even weeks of eating and losing weight: enough for an expenditure estimate with a
  // suggestion that differs from the target. Training days have their own target.
  const steady = await account("steady", "Stefan Stetig");
  for (let ago = 40; ago >= 1; ago--) {
    const date = addDays(TODAY, -ago);
    await eat(steady, date, [...BREAKFAST, ...LUNCH, ...DINNER, ...SNACKS], ago % 2 ? 1.04 : 0.96);
    if (ago % 2 === 0) await upsertWeight(steady.ctx, { date, weightKg: 70 + Math.round(ago * 0.5) / 10 });
  }
  await upsertWeight(steady.ctx, { date: TODAY, weightKg: 70 });
  await upsertDefaultGoalProfile(steady.ctx, {
    calorieTarget: 1800,
    calorieSource: "manual",
    macroMode: "grams",
    grams: { proteinG: 130, fatG: 60 },
  });
  await createDerivedGoalProfile(steady.ctx, { kind: "training", weekdays: [2, 4] });
  await refreshTargetsFrom(steady.ctx, TODAY);

  // Weigh-ins that cannot be true, so the estimate falls outside what a body can burn.
  const implausible = await account("implausible", "Ina Tippfehler");
  for (let ago = 20; ago >= 1; ago--) {
    const date = addDays(TODAY, -ago);
    await eat(implausible, date, [...BREAKFAST, ...LUNCH, ...DINNER]);
    await upsertWeight(implausible.ctx, { date, weightKg: 70 + ago * 0.9 });
  }

  const accounts = {
    fresh,
    empty,
    tiny,
    partial,
    active,
    counted,
    scratch,
    full,
    over,
    many,
    long,
    broken,
    steady,
    implausible,
  };
  const fixtures: Fixtures = {
    personas: {
      ...(Object.fromEntries(
        Object.entries(accounts).map(([k, a]) => [k, a.persona]),
      ) as Fixtures["personas"]),
      demo,
    },
  };
  writeFileSync(out, JSON.stringify(fixtures, null, 2));
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
