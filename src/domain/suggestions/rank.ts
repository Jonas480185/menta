import { normalizeFoodText } from "@/domain/food/normalize";
import { formatGrams, formatKcal } from "@/lib/format";
import { daysBetween } from "@/domain/weight/trend";
import type { IsoDate } from "@/lib/dates";
import { fitPortion, portionLabel } from "./portion";
import type {
  Suggestion,
  SuggestionCandidate,
  SuggestionRemaining,
  Suggestions,
  SuggestionsEmptyReason,
} from "./types";

export const DEFAULT_SUGGESTION_LIMIT = 3;
/** Below this there is no room for a real portion. */
export const MIN_REMAINING_KCAL = 100;
/** Coffee, water, spices and the like are not an answer to "what still fits". */
const MIN_SUGGESTION_KCAL = 40;
/** From this much protein on the reason names protein, otherwise carbohydrates. */
const PROTEIN_WORTH_NAMING_G = 3;

const EMPTY_MESSAGES: Record<SuggestionsEmptyReason, string> = {
  no_targets: "Ohne Tagesziel gibt es noch keine Vorschläge.",
  budget_reached: "Dein Tagesziel ist erreicht. Vorschläge gibt es, solange noch etwas offen ist.",
  little_budget: "Für eine ganze Portion ist nur noch wenig offen.",
  no_history: "Sobald du ein paar Lebensmittel geloggt hast, erscheinen hier Vorschläge aus deinem Alltag.",
  nothing_fits: "Von deinen üblichen Portionen passt gerade keine in das, was noch offen ist.",
};

/** Words that say nothing about what a food is. */
const GENERIC_WORDS = new Set(["natur", "frisch", "classic", "original", "gekocht", "mager", "light"]);

const words = (name: string) =>
  normalizeFoodText(name)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !GENERIC_WORDS.has(w));

/**
 * "Skyr Natur" / "Skyr Vanille" share a word; "Magerquark" / "Speisequark" share the head of a
 * German compound. Either makes them the same idea to a reader.
 */
export function isSimilarFood(a: string, b: string): boolean {
  const other = words(b);
  return words(a).some((x) =>
    other.some((y) => x === y || (x.length >= 5 && y.length >= 5 && x.slice(-5) === y.slice(-5))),
  );
}

interface Scored {
  suggestion: Suggestion;
  score: number;
}

function score(c: SuggestionCandidate, s: Suggestion, remaining: SuggestionRemaining, date: IsoDate): number {
  // What matters most: how much of the open protein this covers, and how much of it per kcal.
  const proteinLeft = Math.max(remaining.proteinG, 0);
  const coverage = proteinLeft > 0 ? Math.min(s.proteinG / proteinLeft, 1) : 0;
  const density = s.kcal > 0 ? Math.min((s.proteinG * 4) / s.kcal, 1) : 0;
  const proteinFit = proteinLeft > 0 ? 2 * coverage + density * Math.min(proteinLeft / 40, 1) : 0;

  // Carbs and fat beyond what is left count against it, relative to the size of the portion.
  const overshootG =
    Math.max(0, s.carbsG - Math.max(remaining.carbsG, 0)) +
    2 * Math.max(0, s.fatG - Math.max(remaining.fatG, 0));
  const overshoot = Math.min((overshootG * 4) / s.kcal, 1);

  const familiarity = Math.min(Math.log1p(c.useCount) / Math.log(21), 1);
  const age = c.lastUsed ? Math.max(daysBetween(c.lastUsed, date), 0) : null;
  const recency = age === null ? 0 : Math.max(0, 1 - age / 30);
  const kcalFit = Math.min(s.kcal / remaining.kcal, 1);

  return (
    proteinFit +
    familiarity +
    0.5 * recency +
    0.5 * kcalFit +
    c.mealShare +
    (c.isFavorite ? 0.4 : 0) -
    1.5 * overshoot -
    (c.loggedToday ? 0.75 : 0) -
    (s.isUsualPortion ? 0 : 0.25)
  );
}

function toSuggestion(c: SuggestionCandidate, maxKcal: number): Suggestion | null {
  const portion = fitPortion(c.usual, c.per100.kcal, maxKcal);
  if (!portion) return null;
  const grams = portion.serving.grams * portion.quantity;
  const f = grams / 100;
  const kcal = c.per100.kcal * f;
  if (kcal < MIN_SUGGESTION_KCAL) return null;
  const proteinG = c.per100.proteinG * f;
  const carbsG = c.per100.carbsG * f;

  const lead =
    proteinG >= PROTEIN_WORTH_NAMING_G
      ? `${formatGrams(proteinG)} Protein`
      : `${formatGrams(carbsG)} Kohlenhydrate`;

  return {
    foodId: c.foodId,
    name: c.name,
    brandName: c.brandName,
    kind: c.kind,
    isFavorite: c.isFavorite,
    servingId: portion.serving.id,
    servingLabel: portion.serving.label,
    quantity: portion.quantity,
    grams,
    portionLabel: portionLabel(portion, c.basis),
    isUsualPortion: portion.quantity === c.usual.quantity,
    kcal,
    proteinG,
    carbsG,
    fatG: c.per100.fatG * f,
    reason: `${lead}, ${formatKcal(kcal)}`,
  };
}

export interface RankSuggestionsInput {
  date: IsoDate;
  remaining: SuggestionRemaining | null;
  candidates: readonly SuggestionCandidate[];
  limit?: number;
}

/** Picks a few different foods the user already eats that fit into what is left of the day. */
export function rankSuggestions(input: RankSuggestionsInput): Suggestions {
  const { date, remaining, candidates, limit = DEFAULT_SUGGESTION_LIMIT } = input;
  const none = (reason: SuggestionsEmptyReason): Suggestions => ({
    date,
    remaining,
    items: [],
    empty: { reason, message: EMPTY_MESSAGES[reason] },
  });

  if (!remaining) return none("no_targets");
  if (remaining.kcal <= 0) return none("budget_reached");
  if (remaining.kcal < MIN_REMAINING_KCAL) return none("little_budget");
  if (candidates.length === 0) return none("no_history");

  const scored: Scored[] = candidates.flatMap((c) => {
    const suggestion = toSuggestion(c, remaining.kcal);
    return suggestion ? [{ suggestion, score: score(c, suggestion, remaining, date) }] : [];
  });
  scored.sort((a, b) => b.score - a.score || a.suggestion.name.localeCompare(b.suggestion.name, "de"));

  const items: Suggestion[] = [];
  for (const { suggestion } of scored) {
    if (items.length >= limit) break;
    if (items.some((chosen) => isSimilarFood(chosen.name, suggestion.name))) continue;
    items.push(suggestion);
  }
  return items.length > 0 ? { date, remaining, items, empty: null } : none("nothing_fits");
}
