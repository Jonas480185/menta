/**
 * The example day on the public pages, so a visitor sees the product before signing in.
 * It is always shown labelled as an example.
 */
export const EXAMPLE_DAY = {
  targetKcal: 2200,
  meals: [
    { id: "breakfast", label: "Frühstück", kcal: 500, foods: "Haferflocken, Skyr, Banane" },
    { id: "lunch", label: "Mittagessen", kcal: 600, foods: "Hähnchenbrust, Reis, Brokkoli" },
    { id: "snack", label: "Snacks", kcal: 380, foods: "Apfel, Mandeln, Joghurt" },
  ],
  macros: {
    values: { proteinG: 98, carbsG: 164, fatG: 39 },
    targets: { proteinG: 140, carbsG: 250, fatG: 70 },
  },
};
