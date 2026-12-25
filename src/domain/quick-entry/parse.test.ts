import { describe, expect, it } from "vitest";
import { MAX_ITEMS, MAX_NAME_LENGTH, MAX_TEXT_LENGTH, parseItem, parseQuickEntry } from "./parse";

const items = (text: string) => parseQuickEntry(text).phrases.flatMap((p) => p.items);
const brief = (text: string) => items(text).map((i) => [i.quantity, i.unit, i.name]);

describe("amounts and units", () => {
  it.each([
    ["80 g Haferflocken", 80, "g", "Haferflocken"],
    ["80g Haferflocken", 80, "g", "Haferflocken"],
    ["1,5 kg Kartoffeln", 1500, "g", "Kartoffel"],
    ["0,5l Milch", 500, "ml", "Milch"],
    ["250 ml Milch", 250, "ml", "Milch"],
    ["33 cl Cola", 330, "ml", "Cola"],
    ["2 EL Olivenöl", 2, "tbsp", "Olivenöl"],
    ["1 TL Honig", 1, "tsp", "Honig"],
    ["eine Tasse Kaffee", 1, "cup", "Kaffee"],
    ["ein Glas Orangensaft", 1, "glass", "Orangensaft"],
    ["2 Scheiben Gouda", 2, "slice", "Gouda"],
    ["3 Stück Sushi", 3, "piece", "Sushi"],
    ["1 Portion Lasagne", 1, "portion", "Lasagne"],
    ["ein Becher Joghurt", 1, "tub", "Joghurt"],
    ["1 Dose Thunfisch", 1, "can", "Thunfisch"],
    ["eine Handvoll Mandeln", 1, "handful", "Mandel"],
    ["eine Hand voll Mandeln", 1, "handful", "Mandel"],
    ["1 Packung Feta", 1, "package", "Feta"],
    ["1 Glas von der Apfelschorle", 1, "glass", "der Apfelschorle"],
    ["Glas Wasser", null, "glass", "Wasser"],
    ["Haferflocken 80 g", 80, "g", "Haferflocken"],
    ["Haferflocken (80g)", 80, "g", "Haferflocken"],
    ["Banane x2", 2, null, "Banane"],
    ["2x Banane", 2, null, "Banane"],
    ["3 Eier", 3, null, "Ei"],
  ] as const)("%s", (text, quantity, unit, name) => {
    expect(brief(text)).toEqual([[quantity, unit, name]]);
  });

  it.each([
    ["ein Apfel", 1],
    ["eine Banane", 1],
    ["zwei Bananen", 2],
    ["zwölf Erdbeeren", 12],
    ["halbe Avocado", 0.5],
    ["ein halbes Brötchen", 0.5],
    ["eine halbe Gurke", 0.5],
    ["anderthalb Brötchen", 1.5],
    ["eineinhalb Brötchen", 1.5],
    ["ein viertel Kuchen", 0.25],
    ["½ Avocado", 0.5],
    ["1½ Brötchen", 1.5],
    ["1 1/2 Brötchen", 1.5],
    ["3/4 Pizza", 0.75],
    ["1,5 Brötchen", 1.5],
  ])("reads the number in %s", (text, quantity) => {
    expect(items(text)[0].quantity).toBe(quantity);
  });

  it.each(["2-3 Mandarinen", "2 - 3 Mandarinen", "2 bis 3 Mandarinen", "zwei bis drei Mandarinen"])(
    "averages the range in %s",
    (text) => {
      expect(items(text)[0]).toMatchObject({ quantity: 2.5, range: { min: 2, max: 3 }, name: "Mandarine" });
    },
  );

  it("keeps percentages in the name", () => {
    expect(brief("200 g Joghurt 3,5 %")).toEqual([[200, "g", "Joghurt 3,5%"]]);
    expect(brief("Milch 1,5% 200ml")).toEqual([[200, "ml", "Milch 1,5%"]]);
  });

  it("reads size words only next to an amount", () => {
    expect(items("ein kleiner Apfel")[0]).toMatchObject({ size: "small", name: "Apfel" });
    expect(items("2 große Eier")[0]).toMatchObject({ size: "large", name: "Ei" });
    expect(items("eine große Tasse Kaffee")[0]).toMatchObject({ size: "large", unit: "cup", name: "Kaffee" });
    expect(items("Große Bohnen")[0]).toMatchObject({ name: "Große Bohnen" });
  });

  it("marks vague amounts and drops filler words", () => {
    expect(items("ich hatte heute etwas Frischkäse")[0]).toMatchObject({ vague: true, name: "Frischkäse" });
    expect(items("ein paar Nüsse")[0]).toMatchObject({ vague: true, quantity: null, name: "Nuss" });
    expect(brief("Frühstück: 2 Eier")).toEqual([[2, null, "Ei"]]);
    expect(brief("zum Abendessen 100 g Brot gegessen")).toEqual([[100, "g", "Brot"]]);
  });
});

describe("separators", () => {
  it("splits on commas, newlines, plus, semicolons and connectors", () => {
    expect(brief("2 Eier, 80 g Haferflocken und eine Banane")).toEqual([
      [2, null, "Ei"],
      [80, "g", "Haferflocken"],
      [1, null, "Banane"],
    ]);
    expect(items("Apfel\nBirne + Kiwi; Mango plus Ananas sowie Feige • Dattel").map((i) => i.name)).toEqual([
      "Apfel",
      "Birne",
      "Kiwi",
      "Mango",
      "Ananas",
      "Feige",
      "Dattel",
    ]);
    expect(items("- 1 Apfel\n- 2 Birnen\n3. Kiwi").map((i) => i.name)).toEqual(["Apfel", "Birne", "Kiwi"]);
  });

  it("never splits a decimal comma", () => {
    expect(brief("1,5 Brötchen,2 Eier")).toEqual([
      [1.5, null, "Brötchen"],
      [2, null, "Ei"],
    ]);
  });

  it("keeps the whole dish next to the parts for und/mit/&", () => {
    const [phrase] = parseQuickEntry("eine Portion Reis mit Hähnchen").phrases;
    expect(phrase.items.map((i) => i.name)).toEqual(["Reis", "Hähnchen"]);
    expect(phrase.combined).toMatchObject({ quantity: 1, unit: "portion", name: "Reis mit Hähnchen" });
  });

  it("offers no whole dish when the later part has its own amount", () => {
    const [phrase] = parseQuickEntry("150 g Reis mit 200 g Hähnchen").phrases;
    expect(phrase.combined).toBeNull();
    expect(phrase.items).toHaveLength(2);
  });

  it("does not split fixed expressions", () => {
    expect(brief("500 g Hackfleisch halb und halb")).toEqual([[500, "g", "Hackfleisch halb und halb"]]);
    expect(items("Milch mit 1,5 %").map((i) => i.name)).toEqual(["Milch mit 1,5%"]);
  });

  it("reads milk in coffee as a splash", () => {
    expect(items("Kaffee mit Milch")[1]).toMatchObject({ unit: "splash", name: "Milch" });
    expect(items("Müsli mit Milch")[1].unit).toBeNull();
    expect(items("Kaffee mit 100 ml Milch")[1]).toMatchObject({ unit: "ml", quantity: 100 });
  });
});

describe("junk and limits", () => {
  it("returns nothing for empty or punctuation-only input", () => {
    expect(items("")).toEqual([]);
    expect(items(" , ; !!! \n -- ")).toEqual([]);
  });

  it("keeps unreadable parts so they can be shown", () => {
    expect(items("asdfgh qwertz")[0].name).toBe("asdfgh qwertz");
    expect(items("123")[0]).toMatchObject({ raw: "123", name: "" });
    expect(items("3 Stück")[0]).toMatchObject({ name: "", quantity: 3, unit: "piece" });
  });

  it("limits item count, name length and text length without dropping silently", () => {
    const many = Array.from({ length: MAX_ITEMS + 3 }, (_, i) => `Apfel${i}`).join(", ");
    const result = parseQuickEntry(many);
    expect(result.phrases).toHaveLength(MAX_ITEMS);
    expect(result.omitted).toEqual(["Apfel25", "Apfel26", "Apfel27"]);
    expect(parseItem("a".repeat(500))!.name).toHaveLength(MAX_NAME_LENGTH);
    expect(parseQuickEntry("a".repeat(MAX_TEXT_LENGTH + 1)).truncated).toBe(true);
    expect(parseItem("99999999 g Reis")!.quantity).toBe(10_000);
  });
});

describe("German number formatting", () => {
  it.each([
    ["1.000 g Reis", 1000, "g"],
    ["1.500 ml Wasser", 1500, "ml"],
    ["1,5 l Wasser", 1500, "ml"],
    ["1.000,5 g Reis", 1000.5, "g"],
    ["Reis 1.000 g", 1000, "g"],
    ["1.000-1.200 g Reis", 1100, "g"],
    ["0.500 l Saft", 500, "ml"],
  ])("reads %s", (text, quantity, unit) => {
    expect(parseItem(text)).toMatchObject({ quantity, unit });
  });
});

describe("zero and cut amounts", () => {
  it("keeps an explicit zero apart from a missing amount", () => {
    expect(parseItem("0 Eier")).toMatchObject({ quantity: null, zero: true, name: "Ei" });
    expect(parseItem("Eier")).not.toHaveProperty("zero");
  });

  it("says when an amount was cut", () => {
    expect(parseItem("99999 kg Reis")).toMatchObject({ quantity: 10_000, cut: true });
    expect(parseItem("500 g Reis")).not.toHaveProperty("cut");
  });
});

describe("sentences", () => {
  const names = (text: string) => parseQuickEntry(text).phrases.flatMap((p) => p.items.map((i) => i.name));

  it("separates items at a full stop", () => {
    expect(names("2 Eier. 1 Banane")).toEqual(["Ei", "Banane"]);
    expect(names("Haferflocken. Banane.")).toEqual(["Haferflocken", "Banane"]);
  });

  it("leaves abbreviations and list numbers alone", () => {
    expect(names("2 Stk. Toast")).toEqual(["Toast"]);
    expect(names("ca. 100 g Reis")).toEqual(["Reis"]);
    expect(names("1. Banane\n2. Apfel")).toEqual(["Banane", "Apfel"]);
    expect(names("Schmelzkäse 45 % i. Tr. 30 g")).toHaveLength(1);
  });
});
