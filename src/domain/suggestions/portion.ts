import { formatNumber, NBSP } from "@/lib/format";
import type { SuggestionPortion, SuggestionServing } from "./types";

/** Things that come in whole pieces are not suggested as halves. */
const WHOLE_UNITS = new Set(["piece", "slice", "bottle", "can", "egg"]);

/** True for amounts entered in grams or millilitres instead of a named serving. */
function isBaseAmount(serving: SuggestionServing): boolean {
  return serving.id === null || serving.unit === "g" || serving.unit === "ml";
}

/** Smallest step, as a quantity of the serving: 25 g/ml, one piece or half a serving. */
function quantityStep(serving: SuggestionServing): number {
  if (isBaseAmount(serving)) return 25 / serving.grams;
  return WHOLE_UNITS.has(serving.unit) ? 1 : 0.5;
}

/**
 * The usual portion if it fits into `maxKcal`, else the largest natural step below it that does.
 * Never below half of the usual amount (that would not be the same meal any more) and never more
 * than usual. null when no sensible portion fits.
 */
export function fitPortion(
  usual: SuggestionPortion,
  kcalPer100: number,
  maxKcal: number,
): SuggestionPortion | null {
  const kcalOf = (quantity: number) => (kcalPer100 * usual.serving.grams * quantity) / 100;
  if (kcalOf(usual.quantity) <= maxKcal) return usual;

  const step = quantityStep(usual.serving);
  const min = usual.quantity / 2;
  for (let n = Math.ceil(usual.quantity / step) - 1; n * step >= min - 1e-9 && n > 0; n--) {
    const quantity = n * step;
    if (kcalOf(quantity) <= maxKcal) return { serving: usual.serving, quantity };
  }
  return null;
}

/** "150 g", "1 Scheibe (30 g)" or "2 × 1 Scheibe (30 g)". */
export function portionLabel({ serving, quantity }: SuggestionPortion, basis: "g" | "ml"): string {
  if (isBaseAmount(serving)) return `${formatNumber(serving.grams * quantity)}${NBSP}${basis}`;
  if (quantity === 1) return serving.label;
  return `${formatNumber(quantity, { maxFractionDigits: 2 })} × ${serving.label}`;
}
