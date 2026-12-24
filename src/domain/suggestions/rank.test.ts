import { describe, expect, it } from "vitest";
import { fitPortion, portionLabel } from "./portion";
import { isSimilarFood, rankSuggestions } from "./rank";
import type { SuggestionCandidate, SuggestionPortion, SuggestionRemaining } from "./types";

const grams = (quantity: number): SuggestionPortion => ({
  serving: { id: null, label: "100 g", grams: 100, unit: "g" },
  quantity,
});
const pieces = (quantity: number, unit = "piece"): SuggestionPortion => ({
  serving: { id: "s", label: "1 Stück (60 g)", grams: 60, unit },
  quantity,
});

function candidate(name: string, over: Partial<SuggestionCandidate> = {}): SuggestionCandidate {
  return {
    foodId: name,
    name,
    brandName: null,
    kind: "food",
    basis: "g",
    per100: { kcal: 100, proteinG: 10, carbsG: 8, fatG: 2 },
    usual: grams(2),
    useCount: 3,
    lastUsed: "2026-03-01",
    isFavorite: false,
    mealShare: 0,
    loggedToday: false,
    ...over,
  };
}

const left: SuggestionRemaining = { kcal: 600, proteinG: 50, carbsG: 60, fatG: 20 };
const rank = (candidates: SuggestionCandidate[], remaining: SuggestionRemaining | null = left) =>
  rankSuggestions({ date: "2026-03-02", remaining, candidates });
const text = (s: string) => s.replace(/\u00A0/g, " ");

describe("fitPortion", () => {
  it("keeps the usual portion when it fits and never scales up", () => {
    expect(fitPortion(grams(1.5), 100, 800)).toEqual(grams(1.5));
  });

  it("steps down grams by 25 g, not below half", () => {
    expect(fitPortion(grams(2), 100, 180)?.quantity).toBe(1.75);
    expect(fitPortion(grams(2), 100, 100)?.quantity).toBe(1);
    expect(fitPortion(grams(2), 100, 90)).toBeNull();
  });

  it("keeps pieces whole and allows half servings", () => {
    expect(fitPortion(pieces(3), 200, 250)?.quantity).toBe(2);
    expect(fitPortion(pieces(1), 200, 100)).toBeNull();
    expect(fitPortion(pieces(1, "serving"), 200, 70)?.quantity).toBe(0.5);
  });

  it("labels portions", () => {
    expect(text(portionLabel(grams(1.5), "ml"))).toBe("150 ml");
    expect(portionLabel(pieces(1), "g")).toBe("1 Stück (60 g)");
    expect(text(portionLabel(pieces(2), "g"))).toBe("2 × 1 Stück (60 g)");
  });
});

describe("isSimilarFood", () => {
  it("matches shared words and compound heads, not generic words", () => {
    expect(isSimilarFood("Skyr Natur", "Skyr Vanille")).toBe(true);
    expect(isSimilarFood("Magerquark", "Speisequark 20 %")).toBe(true);
    expect(isSimilarFood("Joghurt Natur", "Tofu Natur")).toBe(false);
  });
});

describe("rankSuggestions", () => {
  it("gives the reason for an empty result", () => {
    const some = [candidate("Skyr")];
    const reason = (r: ReturnType<typeof rank>) => r.empty?.reason;
    expect(reason(rank(some, null))).toBe("no_targets");
    expect(reason(rank(some, { ...left, kcal: -80 }))).toBe("budget_reached");
    expect(reason(rank(some, { ...left, kcal: 60 }))).toBe("little_budget");
    expect(reason(rank([]))).toBe("no_history");
    expect(
      reason(
        rank([candidate("Öl", { per100: { kcal: 900, proteinG: 0, carbsG: 0, fatG: 100 } })], {
          ...left,
          kcal: 150,
        }),
      ),
    ).toBe("nothing_fits");
    for (const r of [
      rank([], null),
      rank([]),
      rank(some, { ...left, kcal: 60 }),
      rank(some, { ...left, kcal: 0 }),
    ]) {
      expect(r.empty?.message).not.toMatch(/verzicht|auslass|ausgleich|verbrenn|[–—!]/i);
    }
  });

  it("returns loggable portions with a factual reason", () => {
    const [s] = rank([candidate("Skyr", { per100: { kcal: 105, proteinG: 14, carbsG: 4, fatG: 0 } })]).items;
    expect(s).toMatchObject({ servingId: null, quantity: 2, grams: 200, isUsualPortion: true, kcal: 210 });
    expect(text(s.portionLabel)).toBe("200 g");
    expect(text(s.reason)).toBe("28 g Protein, 210 kcal");
  });

  it("never exceeds what is left", () => {
    const r = rank([candidate("Reis", { usual: grams(4) })], { ...left, kcal: 260 });
    expect(r.items[0]).toMatchObject({ quantity: 2.5, kcal: 250, isUsualPortion: false });
  });

  it("prefers protein while protein is open", () => {
    const r = rank([
      candidate("Brezel", { per100: { kcal: 100, proteinG: 1, carbsG: 20, fatG: 1 } }),
      candidate("Hähnchen", { per100: { kcal: 100, proteinG: 22, carbsG: 0, fatG: 1 } }),
    ]);
    expect(r.items.map((i) => i.name)).toEqual(["Hähnchen", "Brezel"]);
    expect(text(r.items[1].reason)).toBe("40 g Kohlenhydrate, 200 kcal");
  });

  it("uses meal habit, favorites and whether it was already eaten today", () => {
    const names = (c: SuggestionCandidate[]) => rank(c).items.map((i) => i.name);
    expect(names([candidate("Apfel"), candidate("Banane", { mealShare: 1 })])[0]).toBe("Banane");
    expect(names([candidate("Apfel"), candidate("Banane", { isFavorite: true })])[0]).toBe("Banane");
    expect(names([candidate("Apfel", { loggedToday: true }), candidate("Banane")])[0]).toBe("Banane");
  });

  it("does not offer three versions of the same thing and stops at three", () => {
    const r = rank(
      ["Skyr Natur", "Skyr Vanille", "Skyr Kirsche", "Apfel", "Tofu", "Linsen"].map((n) => candidate(n)),
    );
    expect(r.items).toHaveLength(3);
    expect(r.items.filter((i) => i.name.startsWith("Skyr")).length).toBeLessThanOrEqual(1);
  });
});
