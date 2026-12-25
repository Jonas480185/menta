import "server-only";
import { displayBrand } from "@/domain/food/listing";
import { and, between, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import {
  rankSuggestions,
  suggestionsInputSchema,
  type SuggestionCandidate,
  type SuggestionPortion,
  type SuggestionServing,
  type Suggestions,
  type SuggestionsRequest,
} from "@/domain/suggestions";
import { addDays, todayInTimezone, type IsoDate } from "@/lib/dates";
import { notFound } from "@/lib/errors";
import type { ServiceContext } from "@/server/context";
import {
  favoriteFoods,
  foods,
  foodServings,
  foodUsage,
  mealEntries,
  meals,
  recipes,
} from "@/server/db/schema";
import { getDaySummary } from "@/server/services/nutrition";

/** How far back entries count towards "the usual portion" and the meal habit. */
export const HABIT_WINDOW_DAYS = 90;
/** Older history beyond the habit window: only the most recently used foods are considered. */
const HISTORY_LIMIT = 150;

type FoodRow = typeof foods.$inferSelect;
type ServingRow = typeof foodServings.$inferSelect;
type UsageRow = typeof foodUsage.$inferSelect;
interface HabitEntry {
  foodId: string | null;
  mealId: string;
  date: IsoDate;
  servingId: string | null;
  servingGrams: number;
  quantity: number;
}

async function assertOwnMeal(ctx: ServiceContext, mealId: string): Promise<void> {
  const [meal] = await ctx.db
    .select({ id: meals.id })
    .from(meals)
    .where(and(eq(meals.id, mealId), eq(meals.userId, ctx.userId)));
  if (!meal) throw notFound("Mahlzeit");
}

const toServing = (s: ServingRow): SuggestionServing => ({
  id: s.id,
  label: s.label,
  grams: s.grams,
  unit: s.unit,
});

/**
 * The portion logged most often (newest wins a tie). Falls back to the remembered last portion,
 * then to the food's default serving. `entries` are newest first.
 */
function usualPortion(
  food: FoodRow,
  servings: readonly ServingRow[],
  entries: readonly HabitEntry[],
  usage: UsageRow | undefined,
): SuggestionPortion {
  const basis = food.nutrientBasis;
  const base: SuggestionServing = { id: null, label: `100 ${basis}`, grams: 100, unit: basis };
  const byId = new Map(servings.map((s) => [s.id, s]));

  const counts = new Map<string, { entry: HabitEntry; n: number }>();
  for (const e of entries) {
    const key = `${e.servingId ?? ""}|${e.servingGrams}|${e.quantity}`;
    const hit = counts.get(key);
    if (hit) hit.n += 1;
    else counts.set(key, { entry: e, n: 1 });
  }
  // Stable sort: among equally frequent portions the newest stays first.
  const usual = [...counts.values()].sort((a, b) => b.n - a.n)[0]?.entry;
  if (usual) {
    const serving = usual.servingId ? byId.get(usual.servingId) : undefined;
    if (serving) return { serving: toServing(serving), quantity: usual.quantity };
    // The serving is gone or was "per 100": keep the same amount in base units.
    return { serving: base, quantity: (usual.servingGrams * usual.quantity) / 100 };
  }

  const last = usage?.lastServingId ? byId.get(usage.lastServingId) : undefined;
  if (usage?.lastQuantity && (last || usage.lastServingId === null)) {
    return { serving: last ? toServing(last) : base, quantity: usage.lastQuantity };
  }
  const fallback = servings.find((s) => s.isDefault);
  return { serving: fallback ? toServing(fallback) : base, quantity: 1 };
}

function groupBy<T, K>(list: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of list) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

/** Everything the user already eats, saved or cooks, with habit data. A fixed number of queries. */
async function loadCandidates(
  ctx: ServiceContext,
  date: IsoDate,
  mealId: string | undefined,
): Promise<SuggestionCandidate[]> {
  const [usage, favorites, ownRecipes, entries] = await Promise.all([
    ctx.db
      .select()
      .from(foodUsage)
      .where(eq(foodUsage.userId, ctx.userId))
      .orderBy(desc(foodUsage.lastUsedAt))
      .limit(HISTORY_LIMIT),
    ctx.db
      .select({ foodId: favoriteFoods.foodId })
      .from(favoriteFoods)
      .where(eq(favoriteFoods.userId, ctx.userId)),
    ctx.db
      .select({ foodId: recipes.foodId })
      .from(recipes)
      .where(and(eq(recipes.userId, ctx.userId), isNotNull(recipes.foodId))),
    // Also a source of candidates: copied days do not touch food_usage.
    ctx.db
      .select({
        foodId: mealEntries.foodId,
        mealId: mealEntries.mealId,
        date: mealEntries.date,
        servingId: mealEntries.servingId,
        servingGrams: mealEntries.servingGrams,
        quantity: mealEntries.quantity,
      })
      .from(mealEntries)
      .where(
        and(
          eq(mealEntries.userId, ctx.userId),
          isNotNull(mealEntries.foodId),
          between(mealEntries.date, addDays(date, -HABIT_WINDOW_DAYS), date),
        ),
      )
      .orderBy(desc(mealEntries.date), desc(mealEntries.loggedAt), desc(mealEntries.id)),
  ]);
  const usageBy = new Map(usage.map((u) => [u.foodId, u]));
  const entriesBy = groupBy(entries, (e) => e.foodId);
  const favoriteIds = new Set(favorites.map((f) => f.foodId));
  const ids = [
    ...new Set(
      [...usageBy.keys(), ...entriesBy.keys(), ...favoriteIds, ...ownRecipes.map((r) => r.foodId)].filter(
        (id): id is string => id !== null,
      ),
    ),
  ];
  if (ids.length === 0) return [];

  const [foodRows, servingRows] = await Promise.all([
    ctx.db
      .select()
      .from(foods)
      .where(
        and(
          inArray(foods.id, ids),
          eq(foods.isArchived, false),
          or(isNull(foods.ownerUserId), eq(foods.ownerUserId, ctx.userId)),
        ),
      ),
    ctx.db.select().from(foodServings).where(inArray(foodServings.foodId, ids)),
  ]);
  const servingsBy = groupBy(servingRows, (s) => s.foodId);

  return foodRows.map((food) => {
    const own = entriesBy.get(food.id) ?? [];
    const u = usageBy.get(food.id);
    return {
      foodId: food.id,
      name: food.name,
      brandName: displayBrand(food.brandName),
      kind: food.source === "recipe" ? "recipe" : "food",
      basis: food.nutrientBasis,
      per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
      usual: usualPortion(food, servingsBy.get(food.id) ?? [], own, u),
      useCount: Math.max(u?.useCount ?? 0, own.length),
      lastUsed: own[0]?.date ?? (u ? todayInTimezone(ctx.timezone, u.lastUsedAt) : null),
      isFavorite: favoriteIds.has(food.id),
      mealShare: mealId && own.length > 0 ? own.filter((e) => e.mealId === mealId).length / own.length : 0,
      loggedToday: own.some((e) => e.date === date),
    };
  });
}

/** "Passt noch": foods and recipes of the user that fit into what is left of `date`. */
export async function getSuggestions(
  ctx: ServiceContext,
  input: SuggestionsRequest,
  /** The summary of `date`, if the caller already loads it. */
  loadedDay?: ReturnType<typeof getDaySummary>,
): Promise<Suggestions> {
  const { date, mealId } = suggestionsInputSchema.parse(input);
  if (mealId) await assertOwnMeal(ctx, mealId);
  const day = await (loadedDay ?? getDaySummary(ctx, date));
  return rankSuggestions({
    date,
    remaining: day.remaining,
    candidates: day.remaining ? await loadCandidates(ctx, date, mealId) : [],
  });
}
