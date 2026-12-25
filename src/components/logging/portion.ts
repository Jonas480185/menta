/*
 * The amount a portion picker shows: a count of the chosen serving, or plain g/ml when there is
 * none. Entries are stored as "serving x quantity", where the serving-less unit is 100 g/ml.
 */
export interface Serving {
  id: string;
  label: string;
  grams: number;
}

export function amountToGrams(serving: Serving | null, amount: number | null): number {
  return (serving?.grams ?? 1) * (amount ?? 0);
}

export function amountToQuantity(servingId: string | null, amount: number): number {
  return servingId ? amount : amount / 100;
}

export function quantityToAmount(servingId: string | null, quantity: number): number {
  return servingId ? quantity : Math.round(quantity * 1000) / 10;
}

/** A stored "100 g" serving is the same choice as plain grams and would only appear twice. */
export function namedServings<T extends Serving>(servings: T[]): T[] {
  return servings.filter((s) => !/^100\s?(g|ml)$/.test(s.label));
}

/**
 * What a count of a serving is a count of: "Stück" for "1 Stück (mittel)". Labels that bring their
 * own number ("2 Scheiben") keep the multiplication sign, which then says what happens.
 */
export function servingUnit(label: string): string {
  const unit = label.replace(/^1\s+/, "").replace(/\s*\(.*\)$/, "");
  return /^\d/.test(unit) ? "×" : unit;
}
