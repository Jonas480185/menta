/** Pure presentation rules of the diary: how a portion reads and what is known about a day. */
import { saltGFromSodiumMg } from "@/domain/food/nutrients";
import { formatNumber } from "@/lib/format";

export interface PortionInput {
  servingLabel: string;
  quantity: number;
  /** Total base units (g or ml) of the entry. */
  grams: number;
}

/**
 * "70 g" instead of "0,7 × 100 g" for amounts entered by weight; named servings keep their name
 * ("2 × 1 Scheibe"). The unit of a named serving is unknown, so no weight is added to it.
 */
export function portionText({ servingLabel, quantity, grams }: PortionInput): string {
  const base = /^100\s?(g|ml)$/.exec(servingLabel.trim());
  if (base) return `${formatNumber(grams, { maxFractionDigits: grams < 10 ? 1 : 0 })} ${base[1]}`;
  if (quantity === 1) return servingLabel;
  return `${formatNumber(quantity, { maxFractionDigits: 2 })} × ${servingLabel}`;
}

export interface DetailNutrientSource {
  fiberG: number | null;
  sugarG: number | null;
  saturatedFatG: number | null;
  sodiumMg: number | null;
}

export interface DetailNutrient {
  key: "fiber" | "sugar" | "saturatedFat" | "salt";
  label: string;
  /** Grams summed over the entries that state it; `null` if none does. */
  grams: number | null;
  /** Entries without this figure. The sum is a lower bound when this is above 0. */
  unknown: number;
}

const DETAILS = [
  { key: "fiber", label: "Ballaststoffe", read: (e: DetailNutrientSource) => e.fiberG },
  { key: "sugar", label: "Zucker", read: (e: DetailNutrientSource) => e.sugarG },
  { key: "saturatedFat", label: "Gesättigte Fettsäuren", read: (e: DetailNutrientSource) => e.saturatedFatG },
  {
    key: "salt",
    label: "Salz",
    read: (e: DetailNutrientSource) => (e.sodiumMg === null ? null : saltGFromSodiumMg(e.sodiumMg)),
  },
] as const;

/** Fiber, sugar, saturated fat and salt of a day. Missing figures are counted, never read as 0. */
export function detailNutrients(entries: readonly DetailNutrientSource[]): DetailNutrient[] {
  return DETAILS.map(({ key, label, read }) => {
    let grams: number | null = null;
    let unknown = 0;
    for (const entry of entries) {
      const value = read(entry);
      if (value === null) unknown += 1;
      else grams = (grams ?? 0) + value;
    }
    return { key, label, grams, unknown };
  });
}
