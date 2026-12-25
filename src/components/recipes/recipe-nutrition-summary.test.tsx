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
  const today = {
    day: {
      meals: [{ id: "a", label: "Frühstück", kcal: 600 }],
      targetKcal: 2200,
      activityKcal: 0,
      isToday: true,
    },
    targets: { proteinG: 140, carbsG: 250, fatG: 70 },
  };

  it("shows the day after one portion, in the same terms as a food", () => {
    const { container, getByRole } = render(<RecipeNutritionSummary nutrition={nutrition} today={today} />);
    expect(text(container)).toContain("440kcal pro Portion");
    expect(getByRole("region", { name: "Tag nach dem Loggen" })).toHaveTextContent("Heute danach");
    expect(text(container)).toContain("/ 140");
  });

  it("leaves the number of portions to the page header", () => {
    const { container } = render(<RecipeNutritionSummary nutrition={nutrition} />);
    expect(text(container)).not.toContain("2 Portionen");
    expect(text(container)).not.toContain("Heute danach");
  });
});
