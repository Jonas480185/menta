import type { Macros } from "@/domain/nutrition";
import type { IsoDate } from "@/lib/dates";

export interface SuggestionServing {
  /** null → the 100 g/ml base amount. */
  id: string | null;
  label: string;
  /** Base units (g/ml) of one serving. */
  grams: number;
  unit: string;
}

export interface SuggestionPortion {
  serving: SuggestionServing;
  quantity: number;
}

export interface SuggestionCandidate {
  foodId: string;
  name: string;
  brandName: string | null;
  kind: "food" | "recipe";
  basis: "g" | "ml";
  per100: Macros & { kcal: number };
  /** The portion the user normally logs. */
  usual: SuggestionPortion;
  useCount: number;
  lastUsed: IsoDate | null;
  isFavorite: boolean;
  /** Share (0-1) of this food's recent entries that are in the requested meal. */
  mealShare: number;
  loggedToday: boolean;
}

export interface Suggestion {
  foodId: string;
  name: string;
  brandName: string | null;
  kind: "food" | "recipe";
  isFavorite: boolean;
  /** foodId, servingId and quantity can be logged as they are. */
  servingId: string | null;
  servingLabel: string;
  quantity: number;
  grams: number;
  portionLabel: string;
  /** false when the portion was reduced to fit what is left. */
  isUsualPortion: boolean;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  reason: string;
}

export type SuggestionsEmptyReason =
  "no_targets" | "budget_reached" | "little_budget" | "no_history" | "nothing_fits";

export interface SuggestionRemaining extends Macros {
  kcal: number;
}

export interface Suggestions {
  date: IsoDate;
  /** Left for the day, negative = above the target. null without a goal profile. */
  remaining: SuggestionRemaining | null;
  items: Suggestion[];
  empty: { reason: SuggestionsEmptyReason; message: string } | null;
}
