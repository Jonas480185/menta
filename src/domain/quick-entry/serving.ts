/**
 * Turns a parsed amount into "serving × quantity" of a concrete food. Every value that was not
 * typed is reported as an assumption, so the review list never presents a guess as a fact.
 */
import type { NutrientBasis } from "@/domain/nutrition/types";
import type { ParsedItem, QuickUnit } from "./parse";

export interface ServingOption {
  id: string;
  label: string;
  unit: string;
  amount: number;
  grams: number;
  isDefault: boolean;
}

export interface ServingFood {
  basis: NutrientBasis;
  densityGPerMl: number | null;
  servings: readonly ServingOption[];
}

export interface LastPortion {
  servingId: string | null;
  quantity: number | null;
}

export interface ServingChoice {
  /** Null: per 100 g/ml, the convention of the logging service. */
  servingId: string | null;
  servingLabel: string;
  quantity: number;
  /** Total amount in the food's basis (g or ml). */
  grams: number;
  assumptions: string[];
  /** The portion does not answer the typed number; the user has to look at it. */
  uncertain?: true;
  /** A zero was typed: there is nothing to log until an amount is entered. */
  needsAmount?: true;
}

export const MAX_GRAMS = 10_000;

/** One line above this is far more likely a typing slip than a meal. */
const MAX_PLAUSIBLE_GRAMS = 3000;
const MAX_PLAUSIBLE_KCAL = 5000;

/** Judged on what would be logged, because "10000" is harmless or absurd depending on the unit. */
export function isImplausibleAmount(grams: number, kcal: number): boolean {
  return grams > MAX_PLAUSIBLE_GRAMS || kcal > MAX_PLAUSIBLE_KCAL;
}

/** Pieces below this weight are eaten by the handful, so one of them is never the usual portion. */
const SMALL_PIECE_GRAMS = 10;
const MAX_SMALL_PIECES = 100;

/** Servings that a bare number counts: pieces, slices and containers, not handfuls or portions. */
function countsNaturally(s: ServingOption): boolean {
  return (
    ["piece", "slice", "cup", "glass", "can", "bottle", "package"].includes(s.unit) ||
    /stück|riegel|becher|scheibe/i.test(s.label)
  );
}

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

/** Household amounts used when a food has no matching serving of its own. */
const FALLBACK: Record<Exclude<QuickUnit, "g" | "ml">, { grams: number; word: string }> = {
  tbsp: { grams: 15, word: "EL" },
  tsp: { grams: 5, word: "TL" },
  cup: { grams: 200, word: "Tasse" },
  glass: { grams: 200, word: "Glas" },
  slice: { grams: 30, word: "Scheibe" },
  piece: { grams: 100, word: "Stück" },
  portion: { grams: 150, word: "Portion" },
  tub: { grams: 150, word: "Becher" },
  can: { grams: 330, word: "Dose" },
  bottle: { grams: 500, word: "Flasche" },
  package: { grams: 250, word: "Packung" },
  handful: { grams: 30, word: "Handvoll" },
  splash: { grams: 30, word: "Schuss" },
};

/** Which stored serving units answer a typed unit; a matching label word wins over the unit code. */
const SERVING_MATCH: Record<Exclude<QuickUnit, "g" | "ml">, { codes: string[]; label?: RegExp }> = {
  tbsp: { codes: ["tbsp"] },
  tsp: { codes: ["tsp"] },
  cup: { codes: ["cup"], label: /tasse/i },
  glass: { codes: ["glass"], label: /(^|\s)glas/i },
  slice: { codes: ["slice"] },
  piece: { codes: ["piece"] },
  portion: { codes: ["serving"], label: /portion|teller/i },
  tub: { codes: [], label: /becher/i },
  can: { codes: ["can"] },
  bottle: { codes: ["bottle"] },
  package: { codes: ["package"] },
  handful: { codes: [], label: /handvoll/i },
  splash: { codes: [], label: /schuss/i },
};

const SIZE_LABEL = { small: /\(klein|\(s\)/i, medium: /\(mittel|\(m[,)]/i, large: /\(groß|\(l[,)]/i };

/** A whole multipack is not what somebody means by "ein Laugenbrötchen". */
const MAX_COUNTED_PACKAGE = 250;

const isMeasure = (s: ServingOption) => s.unit === "g" || s.unit === "ml";

function preferSize(list: readonly ServingOption[], size: ParsedItem["size"]): ServingOption | undefined {
  return (
    (size && list.find((s) => SIZE_LABEL[size].test(s.label))) ??
    list.find((s) => SIZE_LABEL.medium.test(s.label)) ??
    list.find((s) => s.isDefault) ??
    list[0]
  );
}

/** What "2 Eier" or "eine Cola" counts: pieces, else slices, else the usual container. */
function countableServing(food: ServingFood, size: ParsedItem["size"]): ServingOption | undefined {
  const household = food.servings.filter(
    (s) => !isMeasure(s) && !(s.unit === "package" && s.grams > MAX_COUNTED_PACKAGE),
  );
  for (const code of ["piece", "slice"]) {
    const list = household.filter((s) => s.unit === code);
    if (list.length) return preferSize(list, size);
  }
  return household.find((s) => s.isDefault) ?? household[0];
}

/** "1 Stück (mittel)" already says how many it is; the weight belongs next to it. */
function describe(s: ServingOption, basis: NutrientBasis): string {
  return / (g|ml)\)$/.test(s.label) ? s.label : `${s.label}, ${number.format(s.grams)} ${basis}`;
}

function byGrams(food: ServingFood, grams: number, assumptions: string[]): ServingChoice {
  if (grams > MAX_GRAMS) assumptions = [...assumptions, "Menge auf 10 kg gekürzt"];
  const capped = Math.min(Math.max(grams, 0.1), MAX_GRAMS);
  return {
    servingId: null,
    servingLabel: `100 ${food.basis}`,
    quantity: Math.round(capped * 10) / 1000,
    grams: Math.round(capped * 10) / 10,
    assumptions,
  };
}

function byServing(
  food: ServingFood,
  serving: ServingOption,
  count: number,
  assumptions: string[],
): ServingChoice {
  // A serving may stand for several units ("2 Scheiben"), so count in units, not in servings.
  const quantity =
    Math.round((count / (serving.amount > 0 && !isMeasure(serving) ? serving.amount : 1)) * 1000) / 1000;
  const grams = serving.grams * quantity;
  if (grams > MAX_GRAMS) return byGrams(food, MAX_GRAMS, [...assumptions, "Menge auf 10 kg gekürzt"]);
  return {
    servingId: serving.id,
    servingLabel: serving.label,
    quantity,
    grams: Math.round(grams * 10) / 10,
    assumptions,
  };
}

type Amount = Pick<
  ParsedItem,
  "quantity" | "unit" | "unitWord" | "range" | "size" | "vague" | "zero" | "cut"
>;

export function chooseServing(item: Amount, food: ServingFood, last?: LastPortion | null): ServingChoice {
  if (item.zero) {
    // The usual portion stays selected, so that typing a number is all that is left to do.
    const choice = portionFor({ ...item, zero: false }, food, null);
    return { ...choice, assumptions: ["0 angegeben. Bitte trag eine Menge ein."], needsAmount: true };
  }
  const choice = portionFor(item, food, last);
  if (!item.cut || choice.assumptions.some((a) => a.includes("gekürzt"))) return choice;
  return { ...choice, assumptions: [...choice.assumptions, "Zahl auf 10.000 gekürzt"] };
}

function portionFor(
  item: Amount,
  food: ServingFood,
  last?: LastPortion | null,
): ServingChoice {
  const notes: string[] = [];
  if (item.range) {
    notes.push(`Mittelwert aus ${number.format(item.range.min)} bis ${number.format(item.range.max)}`);
  }
  const { unit, basis } = { unit: item.unit, basis: food.basis };
  const density = food.densityGPerMl && food.densityGPerMl > 0 ? food.densityGPerMl : 1;

  if (unit === "g" || unit === "ml") {
    const amount = item.quantity ?? 100;
    if (item.quantity === null) notes.push(`Menge angenommen: 100 ${unit}`);
    if (unit === basis) return byGrams(food, amount, notes);
    notes.push(unit === "ml" ? "Milliliter in Gramm umgerechnet" : "Gramm in Milliliter umgerechnet");
    return byGrams(food, unit === "ml" ? amount * density : amount / density, notes);
  }

  if (unit) {
    const rule = SERVING_MATCH[unit];
    const word = item.unitWord?.toLowerCase();
    const named = word ? food.servings.filter((s) => s.label.toLowerCase().includes(word)) : [];
    const labelled = rule.label
      ? food.servings.filter((s) => !isMeasure(s) && rule.label!.test(s.label))
      : [];
    const coded = food.servings.filter((s) => rule.codes.includes(s.unit));
    // "ein Stück Pizza" is a slice of it, not the whole pizza.
    const slices = unit === "piece" ? coded.filter((s) => /stück/i.test(s.label)) : [];
    const serving = preferSize(
      named.length ? named : labelled.length ? labelled : slices.length ? slices : coded,
      item.size,
    );
    const count = item.quantity ?? 1;
    if (serving) {
      if (item.quantity === null) notes.push(`Menge angenommen: ${describe(serving, basis)}`);
      return byServing(food, serving, item.quantity ?? serving.amount, notes);
    }
    const fallback = FALLBACK[unit];
    notes.push(`Geschätzt: 1 ${item.unitWord ?? fallback.word} ≈ ${fallback.grams} ${basis}`);
    return byGrams(food, fallback.grams * count, notes);
  }

  const counted = countableServing(food, item.size);
  if (item.quantity !== null) {
    const smallPiece = counted?.unit === "piece" && counted.grams < SMALL_PIECE_GRAMS;
    if (smallPiece && item.quantity <= MAX_SMALL_PIECES) return byServing(food, counted, item.quantity, notes);
    // "200 Quark" means grams, nobody eats 200 pieces.
    if (item.quantity >= 20) {
      notes.push(`Als ${number.format(item.quantity)} ${basis} gelesen`);
      return byGrams(food, item.quantity, notes);
    }
    if (counted && item.quantity > 1 && !countsNaturally(counted)) {
      const one = byServing(food, counted, counted.amount, []);
      return {
        ...one,
        assumptions: [
          ...notes,
          `${number.format(item.quantity)} nicht hochgerechnet, eingesetzt ist ${describe(counted, basis)}`,
        ],
        uncertain: true,
      };
    }
    if (counted) {
      if (counted.unit !== "piece") notes.push(`Gezählt als ${describe(counted, basis)}`);
      return byServing(food, counted, item.quantity, notes);
    }
    notes.push(`Geschätzt: 1 Stück ≈ 100 ${basis}`);
    return byGrams(food, 100 * item.quantity, notes);
  }

  if (!item.vague && last?.quantity) {
    const serving = last.servingId ? food.servings.find((s) => s.id === last.servingId) : undefined;
    if (serving) {
      const choice = byServing(
        food,
        serving,
        last.quantity * (isMeasure(serving) ? 1 : serving.amount),
        notes,
      );
      return { ...choice, assumptions: [...notes, "Menge wie beim letzten Mal"] };
    }
    if (last.servingId === null)
      return byGrams(food, last.quantity * 100, [...notes, "Menge wie beim letzten Mal"]);
  }
  // Without a count the default serving is still the best guess, even a large package.
  const tooSmall = counted?.unit === "piece" && counted.grams < SMALL_PIECE_GRAMS;
  const standard = food.servings.find((s) => s.isDefault);
  const fallback = tooSmall ? (standard ?? counted) : (counted ?? standard);
  const why = item.vague ? "Ungenaue Menge, angenommen" : "Menge angenommen";
  if (fallback)
    return byServing(food, fallback, isMeasure(fallback) ? 1 : fallback.amount, [
      ...notes,
      `${why}: ${describe(fallback, basis)}`,
    ]);
  return byGrams(food, 100, [...notes, `${why}: 100 ${basis}`]);
}
