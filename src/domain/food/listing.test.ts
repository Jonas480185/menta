import { describe, expect, it } from "vitest";
import { displayName, mergeAlike } from "./listing";

describe("displayName", () => {
  it.each([
    ["milch", "Milch"],
    ["MILCH", "Milch"],
    ["haltbare milch", "Haltbare milch"],
    ["dmBio Haferdrink", "dmBio Haferdrink"],
    ["H-Milch", "H-Milch"],
    ["Ei", "Ei"],
  ])("%s → %s", (raw, shown) => expect(displayName(raw)).toBe(shown));
});

describe("mergeAlike", () => {
  const row = (name: string, brandName: string | null, kcal: number) => ({
    name,
    brandName,
    per100: { kcal },
  });

  it("keeps the first of rows that read the same", () => {
    const rows = [
      row("Milch", "Weihenstephan", 64.2),
      row("milch", "weihenstephan", 63.8),
      row("Milch", null, 64),
    ];
    expect(mergeAlike(rows)).toEqual([rows[0], rows[2]]);
  });
});
