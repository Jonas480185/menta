import { describe, expect, it } from "vitest";
import { detailNutrients, portionText } from ".";

describe("portionText", () => {
  it("reads amounts entered by weight as plain grams or millilitres", () => {
    expect(portionText({ servingLabel: "100 g", quantity: 0.7, grams: 70 })).toBe("70 g");
    expect(portionText({ servingLabel: "100 ml", quantity: 2.5, grams: 250 })).toBe("250 ml");
    expect(portionText({ servingLabel: "100 g", quantity: 0.025, grams: 2.5 })).toBe("2,5 g");
  });

  it("keeps the name of a serving and only adds a count when there is one", () => {
    expect(portionText({ servingLabel: "1 Scheibe (30 g)", quantity: 1, grams: 30 })).toBe(
      "1 Scheibe (30 g)",
    );
    expect(portionText({ servingLabel: "1 Scheibe (30 g)", quantity: 1.5, grams: 45 })).toBe(
      "1,5 × 1 Scheibe (30 g)",
    );
  });
});

describe("detailNutrients", () => {
  const entry = { fiberG: 2, sugarG: 5, saturatedFatG: 1, sodiumMg: 400 };

  it("sums known values and shows sodium as salt", () => {
    const [fiber, sugar, saturated, salt] = detailNutrients([entry, entry]);
    expect(fiber).toMatchObject({ grams: 4, unknown: 0 });
    expect(sugar).toMatchObject({ grams: 10, unknown: 0 });
    expect(saturated).toMatchObject({ grams: 2, unknown: 0 });
    expect(salt!.grams).toBeCloseTo(2);
  });

  it("counts missing figures instead of treating them as zero", () => {
    const [fiber, sugar] = detailNutrients([entry, { ...entry, fiberG: null, sugarG: null }]);
    expect(fiber).toMatchObject({ grams: 2, unknown: 1 });
    expect(sugar).toMatchObject({ grams: 5, unknown: 1 });
    expect(detailNutrients([{ ...entry, fiberG: null }])[0]).toMatchObject({ grams: null, unknown: 1 });
  });
});
