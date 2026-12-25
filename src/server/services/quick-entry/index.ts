/**
 * Text entry: resolves typed text into a review list and logs the reviewed list in one go.
 *
 * Lookup order per item: the user's own history (used, favorite, own foods), then the curated
 * German basics, then the full food search. The first two are loaded once for the whole list, so
 * the search only runs for items they cannot answer well (brands, unusual foods).
 */
import { displayBrand } from "@/domain/food/listing";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { computeEntryNutrients } from "@/domain/nutrition";
import { genericFoodFor, type GenericFood } from "@/domain/quick-entry/generic";
import {
  confidenceFor,
  matchKey,
  MIN_MATCH_SCORE,
  scoreNameMatch,
  type MatchConfidence,
} from "@/domain/quick-entry/match";
import {
  MAX_ITEMS,
  MAX_TEXT_LENGTH,
  parseQuickEntry,
  QUICK_UNITS,
  type ParsedItem,
} from "@/domain/quick-entry/parse";
import { chooseServing, type LastPortion, type ServingOption } from "@/domain/quick-entry/serving";
import { ISO_DATE_RE } from "@/lib/dates";
import { inTransaction, type ServiceContext } from "@/server/context";
import { searchFoodsReference } from "@/server/db/food-search-sql";
import { favoriteFoods, foods, foodServings, foodUsage, mealEntries } from "@/server/db/schema";
import { addEntry, entryInputSchema } from "@/server/services/logging";
import { getFoodForUser } from "@/server/services/foods";

export interface QuickEntryFood {
  id: string;
  name: string;
  brandName: string | null;
  source: string;
  basis: "g" | "ml";
  per100: { kcal: number; proteinG: number; carbsG: number; fatG: number };
}

/** One food with its portion for one item: what gets logged if the user accepts it. */
export interface QuickEntryChoice {
  food: QuickEntryFood;
  confidence: MatchConfidence;
  fromHistory: boolean;
  servings: { id: string; label: string; grams: number }[];
  servingId: string | null;
  servingLabel: string;
  quantity: number;
  grams: number;
  nutrients: { kcal: number; proteinG: number; carbsG: number; fatG: number };
  /** German, user-facing: everything about this line that was guessed. */
  assumptions: string[];
  /** A zero was typed: the amount field starts empty. */
  needsAmount?: boolean;
}

export interface QuickEntryItem {
  raw: string;
  name: string;
  parsed: ParsedItem;
  /** Null: not recognised. The item stays in the list so it can be searched by hand. */
  match: QuickEntryChoice | null;
  alternatives: QuickEntryChoice[];
}

export interface QuickEntryResult {
  items: QuickEntryItem[];
  omitted: string[];
  truncated: boolean;
}

/** A memory hit this good makes the full search unnecessary. */
const GOOD_ENOUGH = 0.85;
/** History only takes precedence when the name really fits, not for a shared fragment. */
const HISTORY_SCORE = 0.75;
const MIN_ALTERNATIVE_SCORE = 0.4;
const MAX_ALTERNATIVES = 4;

const columns = {
  id: foods.id,
  name: foods.name,
  brandName: foods.brandName,
  source: foods.source,
  ownerUserId: foods.ownerUserId,
  nutrientBasis: foods.nutrientBasis,
  densityGPerMl: foods.densityGPerMl,
  kcal: foods.kcal,
  proteinG: foods.proteinG,
  carbsG: foods.carbsG,
  fatG: foods.fatG,
  dataQuality: foods.dataQuality,
  popularity: foods.popularity,
};

interface Candidate {
  id: string;
  name: string;
  brandName: string | null;
  source: string;
  ownerUserId: string | null;
  nutrientBasis: "g" | "ml";
  densityGPerMl: number | null;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  dataQuality: string;
  popularity: number;
  inHistory?: boolean;
  last?: LastPortion;
}

interface Ranked {
  food: Candidate;
  score: number;
  rank: number;
  generic: GenericFood | null;
}

async function loadHistory(ctx: ServiceContext): Promise<Candidate[]> {
  const rows = await ctx.db
    .select({
      ...columns,
      usedServingId: foodUsage.lastServingId,
      usedQuantity: foodUsage.lastQuantity,
      used: foodUsage.foodId,
      favorite: favoriteFoods.foodId,
    })
    .from(foods)
    .leftJoin(foodUsage, and(eq(foodUsage.foodId, foods.id), eq(foodUsage.userId, ctx.userId)))
    .leftJoin(favoriteFoods, and(eq(favoriteFoods.foodId, foods.id), eq(favoriteFoods.userId, ctx.userId)))
    .where(
      and(
        eq(foods.isArchived, false),
        or(isNotNull(foodUsage.foodId), isNotNull(favoriteFoods.foodId), eq(foods.ownerUserId, ctx.userId)),
        or(sql`${foods.ownerUserId} is null`, eq(foods.ownerUserId, ctx.userId)),
      ),
    );
  return rows.map(({ used, favorite, usedServingId, usedQuantity, ...food }) => ({
    ...food,
    // Own foods that were never logged or starred are candidates, but not "history".
    inHistory: !!(used || favorite),
    ...(used && { last: { servingId: usedServingId, quantity: usedQuantity } }),
  }));
}

function loadBasics(ctx: ServiceContext): Promise<Candidate[]> {
  return ctx.db
    .select(columns)
    .from(foods)
    .where(and(eq(foods.source, "curated"), eq(foods.visibility, "public"), eq(foods.isArchived, false)));
}

/** The regular food search, run for every query the memory could not answer; rows are loaded once. */
async function searchDatabase(ctx: ServiceContext, queries: string[]): Promise<Map<string, Candidate[]>> {
  const hits = await Promise.all(
    queries.map(async (query) => {
      // Same umlaut variant as the regular search: "haehnchen" → "hähnchen".
      const variants = [
        ...new Set([query, query.replace(/ae/gi, "ä").replace(/oe/gi, "ö").replace(/ue/gi, "ü")]),
      ];
      const sets = await Promise.all(
        variants.map((v) => searchFoodsReference(ctx.db, { query: v, userId: ctx.userId, limit: 40 })),
      );
      return [query, sets.flat().map((row) => row.id)] as const;
    }),
  );
  const ids = [...new Set(hits.flatMap(([, list]) => list))];
  const rows = ids.length ? await ctx.db.select(columns).from(foods).where(inArray(foods.id, ids)) : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  return new Map(hits.map(([query, list]) => [query, list.flatMap((id) => byId.get(id) ?? [])]));
}

const isHistoryHit = (r: Ranked) => !!r.food.inHistory && r.score >= HISTORY_SCORE;

function rank(name: string, candidates: readonly Candidate[]): Ranked[] {
  const generic = genericFoodFor(name);
  const target = generic ? matchKey(generic.name) : null;
  const byId = new Map<string, Ranked>();
  for (const food of candidates) {
    if (byId.has(food.id)) continue;
    let score = scoreNameMatch(name, food.name, food.brandName, food.inHistory || !!food.ownerUserId);
    let used: GenericFood | null = null;
    // The table is the deliberate reading of an everyday word, so it outranks literal near-matches.
    if (generic && food.source === "curated" && matchKey(food.name) === target) {
      score = Math.max(score, 0.97);
      used = generic;
    }
    if (score < MIN_ALTERNATIVE_SCORE) continue;
    const bonus =
      (food.source === "curated" ? 0.06 : 0) +
      (food.ownerUserId ? 0.1 : 0) +
      (food.inHistory ? 0.1 : 0) -
      (food.source === "usda" ? 0.05 : 0) -
      (food.dataQuality === "suspect" ? 0.3 : 0) +
      Math.min(Math.log1p(food.popularity) / 500, 0.02);
    byId.set(food.id, { food, score, rank: score + bonus, generic: used });
  }
  return [...byId.values()].sort(
    (a, b) =>
      Number(isHistoryHit(b)) - Number(isHistoryHit(a)) ||
      b.rank - a.rank ||
      a.food.name.length - b.food.name.length,
  );
}

/** The preselected candidate first, then others with a visibly different name or brand. */
function shortlist(ranked: Ranked[]): { best: Ranked | null; others: Ranked[] } {
  const best = ranked[0] && ranked[0].score >= MIN_MATCH_SCORE ? ranked[0] : null;
  const label = (r: Ranked) => `${matchKey(r.food.name)}|${matchKey(r.food.brandName ?? "")}`;
  const seen = new Set(best ? [label(best)] : []);
  const others: Ranked[] = [];
  for (const r of best ? ranked.slice(1) : ranked) {
    if (others.length >= MAX_ALTERNATIVES) break;
    if (seen.has(label(r))) continue;
    seen.add(label(r));
    others.push(r);
  }
  return { best, others };
}

function toChoice(
  item: ParsedItem,
  food: Candidate,
  servings: ServingOption[],
  confidence: MatchConfidence,
  generic: GenericFood | null,
  inexact = false,
): QuickEntryChoice {
  const choice = chooseServing(
    item,
    { basis: food.nutrientBasis, densityGPerMl: food.densityGPerMl, servings },
    food.last,
  );
  const serving = servings.find((s) => s.id === choice.servingId);
  const { totals } = computeEntryNutrients({
    per100: food,
    servingGrams: serving?.grams ?? 100,
    quantity: choice.quantity,
  });
  const assumptions = [...choice.assumptions];
  if (inexact) assumptions.unshift(`Ähnlichster Treffer: ${food.name}`);
  if (generic?.assumed) {
    assumptions.unshift(`Variante angenommen: ${food.name}${generic.note ? `. ${generic.note}` : ""}`);
  }
  return {
    food: {
      id: food.id,
      name: food.name,
      brandName: displayBrand(food.brandName),
      source: food.source,
      basis: food.nutrientBasis,
      per100: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
    },
    confidence: choice.uncertain ? "low" : confidence,
    ...(choice.needsAmount && { needsAmount: true }),
    fromHistory: !!food.inHistory,
    servings: servings.map((s) => ({ id: s.id, label: s.label, grams: s.grams })),
    servingId: choice.servingId,
    servingLabel: choice.servingLabel,
    quantity: choice.quantity,
    grams: choice.grams,
    nutrients: {
      kcal: totals.kcal,
      proteinG: totals.proteinG,
      carbsG: totals.carbsG,
      fatG: totals.fatG,
    },
    assumptions,
  };
}

async function loadServings(ctx: ServiceContext, foodIds: string[]): Promise<Map<string, ServingOption[]>> {
  const byFood = new Map<string, ServingOption[]>();
  if (!foodIds.length) return byFood;
  const rows = await ctx.db
    .select()
    .from(foodServings)
    .where(inArray(foodServings.foodId, foodIds))
    .orderBy(foodServings.sortOrder, foodServings.grams);
  for (const row of rows) {
    const list = byFood.get(row.foodId);
    if (list) list.push(row);
    else byFood.set(row.foodId, [row]);
  }
  return byFood;
}

const textSchema = z
  .string()
  .trim()
  .min(1, "Bitte gib ein, was du gegessen hast.")
  .max(MAX_TEXT_LENGTH, `Bitte kürze den Text auf höchstens ${MAX_TEXT_LENGTH} Zeichen.`);

/** Parses and matches free text. Reads only: nothing is logged and no external provider is asked. */
export async function resolveQuickEntry(ctx: ServiceContext, text: string): Promise<QuickEntryResult> {
  const parsed = parseQuickEntry(textSchema.parse(text));
  if (!parsed.phrases.length) return { items: [], omitted: parsed.omitted, truncated: parsed.truncated };

  const [history, basics] = await Promise.all([loadHistory(ctx), loadBasics(ctx)]);
  const memory = [...history, ...basics];

  // A dish with "und"/"mit" stays whole only if a known food is really called that.
  const items = parsed.phrases.flatMap((phrase) => {
    const whole = phrase.combined;
    return whole && (rank(whole.name, memory)[0]?.score ?? 0) >= 0.9 ? [whole] : phrase.items;
  });

  const fromMemory = items.map((item) => (item.name ? rank(item.name, memory) : []));
  const open = [
    ...new Set(
      items.flatMap((item, i) =>
        item.name && (fromMemory[i][0]?.score ?? 0) < GOOD_ENOUGH ? [item.name] : [],
      ),
    ),
  ];
  const found = await searchDatabase(ctx, open);

  const lists = items.map((item, i) => {
    const extra = found.get(item.name);
    // History entries come first in the merged list, so they keep their usage data.
    return shortlist(extra ? rank(item.name, [...memory, ...extra]) : fromMemory[i]);
  });

  const ids = [
    ...new Set(lists.flatMap((l) => [l.best, ...l.others].flatMap((r) => (r ? [r.food.id] : [])))),
  ];
  const servings = await loadServings(ctx, ids);

  return {
    items: items.map((item, i) => {
      const { best, others } = lists[i];
      const choice = (r: Ranked) =>
        toChoice(
          item,
          r.food,
          servings.get(r.food.id) ?? [],
          r.generic?.assumed && !isHistoryHit(r)
            ? "medium"
            : confidenceFor(isHistoryHit(r) ? r.score + 0.15 : r.score),
          r.generic,
          !r.generic && !isHistoryHit(r) && r.score < 0.9,
        );
      return {
        raw: item.raw,
        name: item.name,
        parsed: item,
        match: best ? choice(best) : null,
        alternatives: others.map(choice),
      };
    }),
    omitted: parsed.omitted,
    truncated: parsed.truncated,
  };
}

export const parsedAmountSchema = z.object({
  raw: z.string().max(MAX_TEXT_LENGTH),
  name: z.string().max(200),
  quantity: z.number().positive().max(10_000).nullable(),
  unit: z.enum(QUICK_UNITS).nullable(),
  unitWord: z.string().max(20).optional(),
  range: z.object({ min: z.number().nonnegative(), max: z.number().nonnegative() }).optional(),
  size: z.enum(["small", "medium", "large"]).optional(),
  vague: z.boolean().optional(),
  zero: z.boolean().optional(),
  cut: z.boolean().optional(),
});

/** Same portion logic for a food the user picked by hand (replacing a match or an unmatched item). */
export async function chooseForFood(
  ctx: ServiceContext,
  foodId: string,
  item: ParsedItem,
): Promise<QuickEntryChoice> {
  const food = await getFoodForUser(ctx, z.uuid().parse(foodId));
  return toChoice(
    parsedAmountSchema.parse(item),
    {
      ...food,
      ...food.nutrients,
      popularity: food.popularity ?? 0,
      densityGPerMl: food.densityGPerMl ?? null,
      brandName: displayBrand(food.brandName ?? null),
      inHistory: !!food.lastUsage || food.isFavorite,
      ...(food.lastUsage && { last: food.lastUsage }),
    },
    food.servings.map((s) => ({ ...s, isDefault: !!s.isDefault })),
    "high",
    null,
  );
}

// ── Logging the reviewed list ──────────────────────────────────────────────

export const quickLogSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Ungültiges Datum"),
  mealId: z.uuid(),
  items: z
    .array(entryInputSchema.pick({ foodId: true, servingId: true, quantity: true }))
    .min(1, "Es gibt nichts einzutragen.")
    .max(MAX_ITEMS),
});
export type QuickLogInput = z.infer<typeof quickLogSchema>;

/** All entries or none: a single invalid line rolls back the whole list. */
export async function logQuickEntry(
  ctx: ServiceContext,
  input: QuickLogInput,
): Promise<{ entryIds: string[] }> {
  const data = quickLogSchema.parse(input);
  return inTransaction(ctx, async (tx) => {
    const entryIds: string[] = [];
    // Sequential on purpose: each entry takes the next sort position in the meal.
    for (const item of data.items) {
      const row = await addEntry(tx, { date: data.date, mealId: data.mealId, ...item });
      entryIds.push(row.id);
    }
    return { entryIds };
  });
}

export const quickUndoSchema = z.array(z.uuid()).min(1).max(MAX_ITEMS);

/** Removes the entries of one text entry. Ids of other users or already deleted ones are ignored. */
export async function undoQuickEntry(ctx: ServiceContext, entryIds: string[]): Promise<{ removed: number }> {
  const ids = quickUndoSchema.parse(entryIds);
  const rows = await ctx.db
    .delete(mealEntries)
    .where(and(inArray(mealEntries.id, ids), eq(mealEntries.userId, ctx.userId)))
    .returning({ id: mealEntries.id });
  return { removed: rows.length };
}
