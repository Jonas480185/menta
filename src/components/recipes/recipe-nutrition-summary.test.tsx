// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { aggregateRecipe } from "@/domain/recipes";

import { RecipeNutritionSummary } from "./recipe-nutrition-summary";

const nutrition = aggregateRecipe({
  servings: 2,
  totalWeightG: null,
  ingredients: [{ per100: { kcal: 200, proteinG: 10, carbsG: 20, fatG: 8 }, grams: 440, basis: "g" }],
});
const text = (node: Element) => node.textContent?.replace(/\s+/g, " ");

describe("RecipeNutritionSummary", () => {
  it("says what part of the daily target one portion is", () => {
    const { container } = render(<RecipeNutritionSummary nutrition={nutrition} servings={2} targetKcal={2200} />);
    expect(text(container)).toContain("440kcal pro Portion");
    expect(text(container)).toContain("20 % deines Tagesziels von 2.200 kcal");
  });

  it("leaves the share out without a target", () => {
    const { container } = render(<RecipeNutritionSummary nutrition={nutrition} servings={2} />);
    expect(text(container)).not.toContain("Tagesziel");
  });
});
