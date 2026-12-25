import { describe, expect, it } from "vitest";
import { parseItem } from "./parse";
import { chooseServing, isImplausibleAmount, type ServingFood, type ServingOption } from "./serving";

const serving = (
  id: string,
  label: string,
  unit: string,
  grams: number,
  extra: Partial<ServingOption> = {},
) => ({
  id,
  label,
  unit,
  grams,
  amount: 1,
  isDefault: false,
  ...extra,
});

const apple: ServingFood = {
  basis: "g",
  densityGPerMl: null,
  servings: [
    serving("base", "100 g", "g", 100, { amount: 100 }),
    serving("mid", "1 Stück (mittel)", "piece", 180, { isDefault: true }),
    serving("small", "1 Stück (klein)", "piece", 130),
  ],
};
const milk: ServingFood = {
  basis: "ml",
  densityGPerMl: 1.03,
  servings: [
    serving("glass", "1 Glas", "glass", 200, { isDefault: true }),
    serving("splash", "1 Schuss", "serving", 30),
  ],
};
const bread: ServingFood = {
  basis: "g",
  densityGPerMl: null,
  servings: [serving("two", "2 Scheiben (50 g)", "slice", 50, { amount: 2, isDefault: true })],
};
const bare: ServingFood = { basis: "g", densityGPerMl: null, servings: [] };

const choose = (text: string, food: ServingFood, last?: Parameters<typeof chooseServing>[2]) =>
  chooseServing(parseItem(text)!, food, last);

describe("chooseServing", () => {
  it("logs typed grams exactly and without assumptions", () => {
    expect(choose("80 g Apfel", apple)).toMatchObject({
      servingId: null,
      quantity: 0.8,
      grams: 80,
      assumptions: [],
    });
  });

  it("converts between g and ml and says so", () => {
    const choice = choose("103 g Milch", milk);
    expect(choice.grams).toBe(100);
    expect(choice.assumptions).toEqual(["Gramm in Milliliter umgerechnet"]);
  });

  it("counts pieces, preferring the typed size", () => {
    expect(choose("2 Äpfel", apple)).toMatchObject({
      servingId: "mid",
      quantity: 2,
      grams: 360,
      assumptions: [],
    });
    expect(choose("ein kleiner Apfel", apple)).toMatchObject({ servingId: "small", grams: 130 });
  });

  it("counts units, not servings, when a serving holds several", () => {
    expect(choose("3 Scheiben Brot", bread)).toMatchObject({ servingId: "two", quantity: 1.5, grams: 75 });
  });

  it("uses a matching household serving or an announced estimate", () => {
    expect(choose("ein Schuss Milch", milk)).toMatchObject({ servingId: "splash", grams: 30 });
    expect(choose("2 EL Apfel", apple)).toMatchObject({
      servingId: null,
      grams: 30,
      assumptions: ["Geschätzt: 1 EL ≈ 15 g"],
    });
  });

  it("flags every amount that was not typed", () => {
    expect(choose("Apfel", apple)).toMatchObject({
      servingId: "mid",
      assumptions: ["Menge angenommen: 1 Stück (mittel), 180 g"],
    });
    expect(choose("etwas Apfel", apple).assumptions[0]).toMatch(/Ungenaue Menge/);
    expect(choose("Ding", bare)).toMatchObject({ grams: 100, assumptions: ["Menge angenommen: 100 g"] });
    expect(choose("2 Ding", bare)).toMatchObject({ grams: 200, assumptions: ["Geschätzt: 1 Stück ≈ 100 g"] });
    expect(choose("2-3 Äpfel", apple).assumptions).toEqual(["Mittelwert aus 2 bis 3"]);
  });

  it("repeats the last portion when no amount is typed", () => {
    const last = { servingId: "small", quantity: 2 };
    expect(choose("Apfel", apple, last)).toMatchObject({
      servingId: "small",
      quantity: 2,
      assumptions: ["Menge wie beim letzten Mal"],
    });
    expect(choose("Apfel", apple, { servingId: null, quantity: 1.5 })).toMatchObject({ grams: 150 });
    expect(choose("1 Apfel", apple, last).servingId).toBe("mid");
  });

  it("reads a large bare number as weight", () => {
    expect(choose("200 Apfel", apple)).toMatchObject({ grams: 200, assumptions: ["Als 200 g gelesen"] });
  });

  it("takes a slice for 'Stück' but the whole thing for a count", () => {
    const pizza: ServingFood = {
      basis: "g",
      densityGPerMl: null,
      servings: [
        serving("whole", "1 Pizza", "piece", 350, { isDefault: true }),
        serving("eighth", "1 Stück (⅛)", "piece", 45),
      ],
    };
    expect(choose("ein Stück Pizza", pizza).servingId).toBe("eighth");
    expect(choose("eine Pizza", pizza).servingId).toBe("whole");
  });

  it("does not count a multipack as one piece", () => {
    const rolls: ServingFood = {
      basis: "g",
      densityGPerMl: null,
      servings: [serving("pack", "1 Packung (360 g)", "package", 360, { isDefault: true })],
    };
    expect(choose("ein Laugenbrötchen", rolls)).toMatchObject({ servingId: null, grams: 100 });
  });

  it("caps absurd amounts", () => {
    expect(choose("5000 Scheiben Brot", bread).grams).toBeLessThanOrEqual(10_000);
  });
});

describe("counting things that have no piece size", () => {
  const food = (servings: ServingOption[]): ServingFood => ({ basis: "g", densityGPerMl: null, servings });
  const nuts = food([serving("handful", "1 Handvoll", "serving", 30, { isDefault: true })]);
  const pasta = food([serving("plate", "1 Portion", "serving", 250, { isDefault: true })]);
  const cashews = food([
    serving("handful", "1 Handvoll", "serving", 30, { isDefault: true }),
    serving("nut", "1 Stück", "piece", 1.6),
  ]);

  it.each([
    ["10 Cashewkerne", nuts, 30],
    ["12 Nudeln", pasta, 250],
    ["3 Nüsse", nuts, 30],
  ])("does not multiply a handful or portion: %s", (text, f, grams) => {
    const choice = chooseServing(parseItem(text)!, f);
    expect(choice).toMatchObject({ grams, quantity: 1, uncertain: true });
    expect(choice.assumptions.join(" ")).toContain("eingesetzt ist");
  });

  it("counts small pieces once the food has a piece size", () => {
    expect(chooseServing(parseItem("10 Cashewkerne")!, cashews)).toMatchObject({
      servingId: "nut",
      grams: 16,
    });
    expect(chooseServing(parseItem("25 Cashewkerne")!, cashews)).toMatchObject({
      servingId: "nut",
      grams: 40,
    });
    expect(chooseServing(parseItem("80 Cashewkerne")!, cashews).uncertain).toBeUndefined();
  });

  it("does not take one nut for an entry without a number", () => {
    expect(chooseServing(parseItem("Cashewkerne")!, cashews)).toMatchObject({
      servingId: "handful",
      grams: 30,
    });
  });

  it("marks a zero as missing", () => {
    expect(chooseServing(parseItem("0 Cashewkerne")!, nuts)).toMatchObject({ needsAmount: true });
  });

  it("says when the weight was limited", () => {
    expect(chooseServing(parseItem("99999 kg Cashewkerne")!, nuts).assumptions.join(" ")).toContain(
      "gekürzt",
    );
  });
});

describe("isImplausibleAmount", () => {
  it("judges the resulting weight and energy, not the count", () => {
    expect(isImplausibleAmount(10_000, 14_300)).toBe(true);
    expect(isImplausibleAmount(500_000, 715_000)).toBe(true);
    expect(isImplausibleAmount(900, 8_000)).toBe(true);
    expect(isImplausibleAmount(3000, 0)).toBe(false);
    expect(isImplausibleAmount(400, 1000)).toBe(false);
  });
});
