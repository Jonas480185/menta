import { describe, expect, it } from "vitest";
import { genericFoodFor } from "./generic";
import { confidenceFor, MIN_MATCH_SCORE, scoreNameMatch } from "./match";

describe("scoreNameMatch", () => {
  it.each([
    ["Banane", "Banane"],
    ["Möhre", "Karotte (Möhre)"],
    ["Ei", "Ei, hart gekocht"],
    ["Walnuss", "Walnüsse"],
    ["Jogurt", "Joghurt"],
  ])("accepts %s for %s with high confidence", (query, name) => {
    expect(confidenceFor(scoreNameMatch(query, name))).toBe("high");
  });

  it.each([
    ["Ei", "Eisbergsalat"],
    ["Ei", "Eiweißbrot"],
    ["Reis", "Reiswaffeln Natur Bio Vollkorn"],
    ["Linsensuppe", "Erbsensuppe"],
    ["Sushi", "Salami"],
  ])("rejects %s for %s", (query, name) => {
    expect(scoreNameMatch(query, name)).toBeLessThan(MIN_MATCH_SCORE);
  });

  it("forgives typos and finds the head of a compound, with lower confidence", () => {
    expect(scoreNameMatch("Bannane", "Banane")).toBeGreaterThanOrEqual(MIN_MATCH_SCORE);
    expect(confidenceFor(scoreNameMatch("Brot", "Roggenbrot"))).toBe("low");
  });

  it("counts the brand only when it was asked for", () => {
    expect(scoreNameMatch("Kölln Haferflocken", "Haferflocken", "Kölln")).toBeGreaterThan(0.8);
    expect(scoreNameMatch("Currywurst", "Funny frisch Currywurst", "Funnyfrisch")).toBeLessThan(
      MIN_MATCH_SCORE,
    );
    expect(scoreNameMatch("Döner", "Like Döner", "Like")).toBeLessThan(MIN_MATCH_SCORE);
  });
});

describe("genericFoodFor", () => {
  it("points everyday words at a basic food and says when a variant was chosen", () => {
    expect(genericFoodFor("Eier")).toEqual({ name: "Hühnerei", assumed: false });
    expect(genericFoodFor("Milch")?.assumed).toBe(true);
    expect(genericFoodFor("Sushi")).toBeNull();
  });
});
