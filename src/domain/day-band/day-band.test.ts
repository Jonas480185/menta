import { describe, expect, it } from "vitest";
import { BAND_WIDTH_TIERS, bandNames, computeDayBand, distribute, roundToTotal, segmentLabel } from "./index";

const meal = (id: string, kcal: number) => ({ id, label: id, kcal });
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

describe("distribute", () => {
  it("is proportional when nothing is tiny", () => {
    expect(distribute([1, 3], 0.01)).toEqual([0.25, 0.75]);
  });

  it("keeps tiny values visible and still fills the band", () => {
    const [tiny, big, zero] = distribute([2, 2198, 0], 0.012);
    expect(tiny).toBeCloseTo(0.012);
    expect(tiny! + big!).toBeCloseTo(1);
    expect(zero).toBe(0);
  });

  it("falls back to equal shares when the minimum cannot be met", () => {
    expect(distribute([1, 100, 5], 0.5)).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  it("returns zeros for an empty band", () => {
    expect(distribute([0, 0], 0.01)).toEqual([0, 0]);
  });
});

describe("computeDayBand", () => {
  it("is empty without meals and puts the mark at the end", () => {
    const g = computeDayBand({ meals: [], targetKcal: 2200 });
    expect(g).toMatchObject({
      status: "empty",
      segments: [],
      mark: 1,
      freeKcal: 2200,
      overKcal: 0,
      activityStart: null,
    });
  });

  it("lays meals out in order and leaves the rest free", () => {
    const g = computeDayBand({ meals: [meal("a", 500), meal("b", 0), meal("c", 600)], targetKcal: 2000 });
    expect(g.segments.map((s) => s.id)).toEqual(["a", "c"]);
    expect(g.segments[0]).toMatchObject({ start: 0, width: 0.25, within: 1 });
    expect(g.segments[1]!.start).toBeCloseTo(0.25);
    expect(g.segments[1]!.width).toBeCloseTo(0.3);
    expect(g).toMatchObject({ status: "under", freeKcal: 900, eatenKcal: 1100 });
  });

  it("calls a day full close to the budget", () => {
    expect(computeDayBand({ meals: [meal("a", 2173)], targetKcal: 2200 }).status).toBe("full");
  });

  it("scales to the eaten total when over and splits the straddling meal at the mark", () => {
    const g = computeDayBand({ meals: [meal("a", 1500), meal("b", 1000)], targetKcal: 2000 });
    expect(g.status).toBe("over");
    expect(g.overKcal).toBe(500);
    expect(g.mark).toBeCloseTo(0.8);
    expect(g.segments[0]!.within).toBe(1);
    expect(g.segments[1]!.within).toBeCloseTo(0.5);
    expect(sum(g.segments.map((s) => s.width))).toBeCloseTo(1);
  });

  it("marks meals entirely past the target", () => {
    const g = computeDayBand({ meals: [meal("a", 2000), meal("b", 300)], targetKcal: 2000 });
    expect(g.segments[1]!.within).toBe(0);
    expect(g.mark).toBeCloseTo(g.segments[0]!.width);
  });

  it("extends the budget with activity and remembers where the base target was", () => {
    const g = computeDayBand({ meals: [meal("a", 1000)], targetKcal: 2000, activityKcal: 500 });
    expect(g.budgetKcal).toBe(2500);
    expect(g.activityKcal).toBe(500);
    expect(g.freeKcal).toBe(1500);
    expect(g.mark).toBe(1);
    expect(g.activityStart).toBeCloseTo(0.8);
  });

  it("keeps the mark on the same scale as widened tiny segments", () => {
    const g = computeDayBand({ meals: [meal("tiny", 2), meal("big", 2500)], targetKcal: 2200 });
    expect(g.segments[0]!.width).toBeCloseTo(0.07);
    const big = g.segments[1]!;
    expect(g.mark).toBeCloseTo(big.start + big.width * big.within);
  });

  it("shows proportions without a mark when there is no target", () => {
    const g = computeDayBand({
      meals: [meal("a", 100), meal("b", 300)],
      targetKcal: null,
      activityKcal: 200,
    });
    expect(g).toMatchObject({ mark: null, activityStart: null, budgetKcal: 0, overKcal: 0, status: "under" });
    expect(g.segments[1]!.width).toBeCloseTo(0.75);
  });

  it("ignores broken numbers", () => {
    const g = computeDayBand({ meals: [meal("a", Number.NaN), meal("b", -5)], targetKcal: 2000 });
    expect(g.status).toBe("empty");
  });
});

describe("whole kcal", () => {
  it("rounds parts so that they add up to the rounded total", () => {
    expect(roundToTotal([489.6, 689.6])).toEqual([490, 689]);
    expect(roundToTotal([0.5, 0.5, 0.5])).toEqual([1, 1, 0]);
    expect(roundToTotal([490.5, 689.5])).toEqual([491, 689]);
    expect(roundToTotal([Number.NaN, -3, 2.5])).toEqual([0, 0, 3]);
  });

  it("derives what is left from the numbers on screen", () => {
    const g = computeDayBand({
      meals: [meal("a", 490.4), meal("b", 689.4)],
      targetKcal: 2199.5,
      activityKcal: 100.5,
    });
    expect(g.segments.map((s) => s.kcal)).toEqual([491, 689]);
    expect(g).toMatchObject({ eatenKcal: 1180, budgetKcal: 2301, activityKcal: 101, freeKcal: 1121 });
  });

  it("derives the overshoot the same way", () => {
    const g = computeDayBand({ meals: [meal("a", 1000.5), meal("b", 1200.5)], targetKcal: 2000.5 });
    expect(g.eatenKcal).toBe(2201);
    expect(sum(g.segments.map((s) => s.kcal))).toBe(2201);
    expect(g.overKcal).toBe(g.eatenKcal - g.budgetKcal);
  });
});

describe("segmentLabel", () => {
  it("fits Frühstück at 22 % on a 390 px phone without abbreviating it", () => {
    expect(BAND_WIDTH_TIERS[segmentLabel(490 / 2200, "Frühstück", "490")!]).toBeLessThanOrEqual(350);
  });

  it("labels a sliver only once the band is wide enough, or never", () => {
    expect(segmentLabel(0.07, "Snacks", "2")).toBeGreaterThan(0);
    expect(segmentLabel(0.07, "Zwischenmahlzeit am Schreibtisch", "260")).toBeNull();
  });
});

describe("bandNames", () => {
  const share = (kcal: number, name: string) => ({ share: kcal / 2200, name, value: String(kcal) });

  it("decides for the band: one name that never fits takes the names out of all segments", () => {
    expect(bandNames([share(490, "Frühstück"), share(160, "Zwischenmahlzeit am Schreibtisch")])).toBeNull();
  });

  it("keeps names where the widest band has room for every one", () => {
    const tier = bandNames([share(600, "Frühstück"), share(700, "Mittagessen"), share(800, "Abendessen")]);
    expect(BAND_WIDTH_TIERS[tier!]).toBeLessThanOrEqual(400);
  });
});

describe("full day", () => {
  it("lets the meals take the whole band instead of leaving a stub", () => {
    const g = computeDayBand({ meals: [{ id: "a", label: "A", kcal: 2173 }], targetKcal: 2200 });
    expect(g.status).toBe("full");
    expect(g.segments[0]!.width).toBeCloseTo(1);
    expect(g.mark).toBeCloseTo(1);
  });
});
