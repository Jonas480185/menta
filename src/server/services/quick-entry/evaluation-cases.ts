/** Expected food per item (null: nothing suitable exists, so it must stay unmatched) and grams. */
export type Expected = [food: RegExp | null, grams?: number];

export const CASES: [input: string, expected: Expected[]][] = [
  [
    "2 Eier, 80 g Haferflocken und eine Banane",
    [
      [/^Hühnerei$/, 100],
      [/^Haferflocken$/, 80],
      [/^Banane$/, 120],
    ],
  ],
  ["Ein Glas Milch", [[/Milch 1,5/, 200]]],
  ["250g Magerquark", [[/^Magerquark$/, 250]]],
  [
    "2 Scheiben Vollkornbrot mit Butter",
    [
      [/^Vollkornbrot$/, 90],
      [/^Butter$/, 5],
    ],
  ],
  ["1 EL Olivenöl", [[/^Olivenöl$/, 10]]],
  [
    "150 g Reis mit 200 g Hähnchenbrust",
    [
      [/^Reis, weiß/, 150],
      [/^Hähnchenbrust, gebraten$/, 200],
    ],
  ],
  ["ein kleiner Apfel", [[/^Apfel$/, 130]]],
  ["ein Becher Skyr", [[/^Skyr natur$/, 150]]],
  ["30g Nutella", [[/^Nutella$/, 30]]],
  [
    "Kaffee mit Milch",
    [
      [/^Kaffee, schwarz$/, 150],
      [/Milch 1,5/, 30],
    ],
  ],
  ["Spaghetti mit Tomatensauce", [[/^Spaghetti mit Tomatensauce$/, 400]]],
  ["eine Handvoll Walnüsse", [[/^Walnüsse$/, 30]]],
  ["zwei Scheiben Gouda", [[/^Gouda$/, 50]]],
  ["1,5 Brötchen", [[/^Brötchen \(Weizen\)$/, 82.5]]],
  ["½ Avocado", [[/^Avocado$/, 70]]],
  ["2-3 Mandarinen", [[/^Mandarine$/, 187.5]]],
  ["anderthalb Bananen", [[/^Banane$/, 180]]],
  ["0,5 l Apfelschorle", [[/apfelschorle/i, 500]]],
  ["eine Dose Cola", [[/^Cola$/, 330]]],
  [
    "1 Portion Nudeln mit Pesto",
    [
      [/^Nudeln \(gekocht\)$/, 250],
      [/Pesto/, 15],
    ],
  ],
  [
    "Joghurt mit Honig",
    [
      [/^Naturjoghurt/, 150],
      [/^Honig$/, 8],
    ],
  ],
  ["200g griechischer Joghurt", [[/^Griechischer Joghurt/, 200]]],
  ["3 Kartoffeln", [[/kartoffeln/i, 390]]],
  ["150 g Lachs", [[/^Lachs, /, 150]]],
  ["eine Brezel", [[/brezel/i, 85]]],
  [
    "ein Croissant und ein Espresso",
    [
      [/^Croissant$/, 60],
      [/^Espresso$/, 30],
    ],
  ],
  ["2 TL Zucker", [[/^Zucker$/, 8]]],
  ["1 Packung Feta", [[/^Feta$/, 200]]],
  ["5 Erdbeeren", [[/^Erdbeeren$/, 60]]],
  ["ein Müsliriegel", [[/^Müsliriegel$/, 25]]],
  ["300 ml Orangensaft", [[/^Orangensaft$/, 300]]],
  [
    "2 Toast mit Marmelade",
    [
      [/^Toastbrot$/, 50],
      [/^Konfitüre/, 8],
    ],
  ],
  ["ein Bier", [[/^Bier \(Pils\)$/, 330]]],
  ["eine Pizza Salami", [[/^Pizza Salami/, 350]]],
  ["ein Stück Pizza", [[/^Pizza Margherita/, 45]]],
  ["Hafermilch 200 ml", [[/haferm|hafer drink|haferdrink/i, 200]]],
  ["50 g Cashewkerne", [[/^Cashewkerne$/, 50]]],
  ["10 Cashewkerne", [[/^Cashewkerne$/, 16]]],
  ["1 Tafel Schokolade", [[/^Vollmilchschokolade$/, 100]]],
  [
    "Semmel mit Leberwurst",
    [
      [/^Brötchen/, 55],
      [/^Leberwurst$/, 20],
    ],
  ],
  ["ich hatte heute etwas Frischkäse", [[/^Frischkäse/, 20]]],
  ["2 Reiswaffeln", [[/^Reiswaffeln$/, 16]]],
  ["ein Teller Chili con Carne", [[/^Chili con Carne$/, 300]]],
  ["120 g Tofu", [[/^Tofu/, 120]]],
  ["Buttermilch 250ml", [[/^Buttermilch$/, 250]]],
  ["Kölln Müsli 60g", [[/müsli/i, 60]]],
  ["ein halber Liter Wasser", [[/wasser/i, 500]]],
  ["2 EL Erdnussbutter", [[/^Erdnussbutter$/, 32]]],
  [
    "250 g Kartoffelsalat mit 2 Wiener Würstchen",
    [
      [/^Kartoffelsalat$/, 250],
      [/^Wiener Würstchen$/, 100],
    ],
  ],
  ["1 Dose Kichererbsen", [[/^Kichererbsen \(gekocht\)$/, 240]]],
  ["1 Portion Gulasch", [[/^Gulasch\//, 300]]],
  ["2 Bratwürstchen", [[/^Bratwurst/, 200]]],
  ["Bannane", [[/^Banane$/, 120]]],
  ["Rührei aus 3 Eiern", [[/^Rührei$/]]],
  ["Currywurst mit Pommes", [[/^Currywurst/], [/^Pommes/]]],
  ["ein Döner", [[null]]],
  ["3 Stück Sushi", [[null]]],
  ["ein Proteinshake", [[null]]],
];
