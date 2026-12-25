import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/create";
import { foods } from "@/server/db/schema";
import { createTestDb, createTestUser } from "@/test/db";
import { searchFoods } from "./index";

let db: Db;

const food = (name: string, source: "curated" | "off", brandName: string | null = null) => ({
  source,
  visibility: "public" as const,
  name,
  nameNormalized: name.toLowerCase(),
  brandName,
  brandNormalized: brandName?.toLowerCase() ?? null,
  nutrientBasis: "ml" as const,
  kcal: 60,
  proteinG: 3,
  carbsG: 5,
  fatG: 3,
});

beforeAll(async () => {
  db = await createTestDb();
  await db
    .insert(foods)
    .values([
      food("Milch", "off", "Milbona"),
      food("Milch", "off", "ja"),
      food("Fettarme Milch 1,5 %", "curated"),
      food("Vollmilch 3,5 %", "curated"),
      food("Vollmilchschokolade", "curated"),
      // Alphabetically ahead of "Vollmilch", so a plain A to Z cut would drop the more usual one.
      food("Buttermilch", "curated"),
      food("Kakao (Schokomilch)", "curated"),
      food("Kokosmilch (Dose)", "curated"),
      food("Kondensmilch 7,5 %", "curated"),
      food("Magermilch 0,3 %", "curated"),
    ]);
});

describe("searchFoods for an everyday word", () => {
  it("lists the basic foods before branded products, compounds included", async () => {
    const ctx = await createTestUser(db);
    const { items } = await searchFoods(ctx, "milch", { includeExternal: false });
    const names = items.map((i) => i.name);
    expect(names.slice(0, 2)).toEqual(["Fettarme Milch 1,5 %", "Vollmilch 3,5 %"]);
    expect(items.find((i) => i.brandName === "ja!")).toBeDefined();
  });
});
