import { describe, expect, it } from "vitest";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createTestDb } from "../../../src/test/db";
import { writeSnapshotFile, writeSnapshotManifest } from "../../../src/server/food/import/snapshot";
import { seedFoods } from "../../food/seed-foods";
import { isSnapshotImported } from "./02-foods";

async function snapshot(builtAt: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "menta-foods-"));
  const file = await writeSnapshotFile(path.join(dir, "curated.jsonl.gz"), [
    {
      source: "curated",
      sourceId: "apfel",
      name: "Apfel",
      brandName: null,
      barcode: null,
      category: "Obst",
      language: "de",
      countries: ["DE"],
      imageUrl: null,
      nutrientBasis: "g",
      densityGPerMl: null,
      nutrients: { kcal: 52, proteinG: 0.3, carbsG: 13.8, fatG: 0.2 },
      servings: [{ label: "100 g", amount: 100, unit: "g", grams: 100, isDefault: true }],
      popularity: 0,
      qualityFlags: [],
    },
  ]);
  await writeSnapshotManifest(
    {
      version: 1,
      builtAt,
      files: [{ file: "curated.jsonl.gz", source: "curated", description: "t", license: "CC0", ...file }],
    },
    dir,
  );
  return dir;
}

describe("isSnapshotImported", () => {
  it("is true only once this snapshot version is stored", async () => {
    const db = await createTestDb();
    const old = await snapshot("2026-01-01T00:00:00.000Z");
    const newer = await snapshot("2026-02-01T00:00:00.000Z");
    expect(await isSnapshotImported(db, old)).toBe(false);
    await seedFoods(db, { dir: old, log: () => {} });
    expect(await isSnapshotImported(db, old)).toBe(true);
    expect(await isSnapshotImported(db, newer)).toBe(false);
  }, 120_000);
});
