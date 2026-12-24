/**
 * Evaluation of text entry on realistic German inputs against real seed foods: all curated basics
 * plus, for every word typed here, the most popular products and USDA rows that contain it (so the
 * preselection has real competition). Prints the match rate; the thresholds guard regressions.
 *
 * These inputs were also used while tuning the rules, so the rate is an upper bound for unseen text.
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { normalizeFoodText } from "@/domain/food/normalize";
import { GENERIC_TARGETS } from "@/domain/quick-entry/generic";
import { parseQuickEntry } from "@/domain/quick-entry/parse";
import { readSnapshotFile, SEED_DIR } from "@/server/food/import/snapshot";
import { upsertNormalizedFoods } from "@/server/food/persist";
import type { NormalizedFood } from "@/server/food/types";
import { createTestDb, createTestUser } from "@/test/db";
import type { ServiceContext } from "@/server/context";
import { CASES } from "./evaluation-cases";
import { resolveQuickEntry } from "./index";

/** Snapshot rows that could compete: every curated food and the top products per typed word. */
async function loadSubset(): Promise<NormalizedFood[]> {
  const words = [
    ...new Set(
      CASES.flatMap(([input]) => parseQuickEntry(input).phrases.flatMap((p) => p.items))
        .flatMap((item) => normalizeFoodText(item.name).split(" "))
        .filter((w) => w.length >= 3),
    ),
  ];
  const curated: NormalizedFood[] = [];
  const perWord = new Map<string, NormalizedFood[]>(words.map((w) => [w, []]));
  for (const file of ["foods-curated", "foods-usda", "foods-off"]) {
    const suffix = file === "foods-usda" ? ".jsonl.gz" : ".de.jsonl.gz";
    for await (const food of readSnapshotFile(path.join(process.cwd(), SEED_DIR, `${file}${suffix}`))) {
      if (food.source === "curated") curated.push(food);
      else {
        const name = normalizeFoodText(food.name);
        for (const word of words) if (name.includes(word)) perWord.get(word)!.push(food);
      }
    }
  }
  const popular = [...perWord.values()].flatMap((list) =>
    list.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)).slice(0, 12),
  );
  return [...curated, ...new Set(popular)];
}

let ctx: ServiceContext;
let curatedNames: Set<string>;

beforeAll(async () => {
  const db = await createTestDb();
  const subset = await loadSubset();
  await upsertNormalizedFoods(db, subset);
  curatedNames = new Set(subset.filter((f) => f.source === "curated").map((f) => f.name));
  ctx = await createTestUser(db);
}, 300_000);

describe("text entry evaluation", () => {
  it("only points everyday words at foods that exist", () => {
    expect(GENERIC_TARGETS.filter((name) => !curatedNames.has(name))).toEqual([]);
  });

  it("preselects the right food and amount", { timeout: 300_000 }, async () => {
    let items = 0;
    let correct = 0;
    let correctGrams = 0;
    let checkedGrams = 0;
    const wrong: string[] = [];
    const missed: string[] = [];
    const amounts: string[] = [];

    for (const [input, expected] of CASES) {
      const result = await resolveQuickEntry(ctx, input);
      expect(result.items, input).toHaveLength(expected.length);
      for (const [i, [food, grams]] of expected.entries()) {
        const { match, raw } = result.items[i];
        items++;
        const ok = food ? !!match && food.test(match.food.name) : !match;
        if (ok) correct++;
        else if (match) wrong.push(`${raw} → ${match.food.name}`);
        else missed.push(raw);
        if (ok && match && grams !== undefined) {
          checkedGrams++;
          if (Math.abs(match.grams - grams) < 0.05) correctGrams++;
          else amounts.push(`${raw}: ${match.grams} instead of ${grams}`);
        }
      }
    }

    const percent = (a: number, b: number) => `${a}/${b} (${Math.round((a / b) * 100)} %)`;
    console.info(
      [
        `text entry: ${CASES.length} inputs, food correct ${percent(correct, items)}`,
        `amount correct where the food is right ${percent(correctGrams, checkedGrams)}`,
        `wrong food: ${wrong.join("; ") || "none"}`,
        `unmatched although expected: ${missed.join("; ") || "none"}`,
        `other amount: ${amounts.join("; ") || "none"}`,
      ].join("\n"),
    );
    expect(correct / items).toBeGreaterThanOrEqual(0.9);
    expect(wrong.length).toBeLessThanOrEqual(2);
    expect(correctGrams / checkedGrams).toBeGreaterThanOrEqual(0.95);
  });
});
