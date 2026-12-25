import { describe, expect, it } from "vitest";
import type { DailyTargets } from "@/domain/nutrition";
import { addDays, dateRange, type IsoDate } from "@/lib/dates";
import { MAX_FINDINGS } from "./findings";
import { buildWeeklyReview, weekStartOf } from "./review";
import type { ReviewEntryInput, ReviewWeightPoint, WeeklyReviewInput } from "./types";

const MONDAY = "2026-03-09";
const PREV = "2026-03-02";

const TARGET: DailyTargets = {
  calories: 2000,
  proteinG: 120,
  carbsG: 220,
  fatG: 60,
  fiberG: null,
  goalProfileId: null,
  goalProfileName: null,
};

function entry(date: IsoDate, over: Partial<ReviewEntryInput> = {}): ReviewEntryInput {
  return {
    date,
    mealId: "lunch",
    foodId: "rice",
    foodName: "Reis",
    brandName: null,
    kcal: 2000,
    proteinG: 130,
    carbsG: 200,
    fatG: 60,
    ...over,
  };
}

function input(over: Partial<WeeklyReviewInput> = {}): WeeklyReviewInput {
  return {
    weekStart: MONDAY,
    today: "2026-03-20",
    meals: [
      { id: "breakfast", name: "Frühstück" },
      { id: "lunch", name: "Mittagessen" },
    ],
    entries: [],
    targets: new Map(dateRange(PREV, addDays(MONDAY, 6)).map((d) => [d, TARGET])),
    activityKcal: new Map(),
    weight: [],
    ...over,
  };
}

/** One entry per day of the week, starting at `monday`. */
const week = (monday: IsoDate, kcal: (number | null)[], over: Partial<ReviewEntryInput> = {}) =>
  kcal.flatMap((k, i) => (k === null ? [] : [entry(addDays(monday, i), { kcal: k, ...over })]));

const ids = (r: ReturnType<typeof buildWeeklyReview>) => r.findings.map((f) => f.id);

describe("weekStartOf", () => {
  it("returns the Monday for every day of the week", () => {
    for (const d of dateRange(MONDAY, "2026-03-15")) expect(weekStartOf(d)).toBe(MONDAY);
    expect(weekStartOf("2026-03-16")).toBe("2026-03-16");
  });
});

describe("buildWeeklyReview", () => {
  it("handles an empty week", () => {
    const r = buildWeeklyReview(input());
    expect(r.days.map((d) => d.state)).toEqual(Array(7).fill("empty"));
    expect(r.averages).toBeNull();
    expect(r.target).toBeNull();
    expect(r.weight).toBeNull();
    expect(r.mealSplit).toEqual([]);
    expect(r.findings).toEqual([]);
    expect(r.findingsNote).toContain("3");
  });

  it("averages logged days only and builds the meal split", () => {
    const r = buildWeeklyReview(
      input({
        entries: [
          entry(MONDAY, { mealId: "lunch", kcal: 1500 }),
          entry(MONDAY, { mealId: "breakfast", kcal: 500 }),
          entry(addDays(MONDAY, 2), { kcal: 1000, proteinG: 50 }),
        ],
        activityKcal: new Map([[MONDAY, 300]]),
      }),
    );
    expect(r.loggedDays).toBe(2);
    expect(r.averages).toMatchObject({ days: 2, kcal: 1500 });
    expect(r.days[0]).toMatchObject({ targetKcal: 2000, activityKcal: 300, budgetKcal: 2300 });
    expect(r.days[0].meals.map((m) => m.name)).toEqual(["Frühstück", "Mittagessen"]);
    expect(r.target).toMatchObject({ days: 2, budgetKcal: 2150, deltaKcal: -650 });
    expect(r.protein).toMatchObject({ hitDays: 1, days: 2 });
    expect(r.mealSplit.map((m) => [m.name, m.kcal])).toEqual([
      ["Frühstück", 250],
      ["Mittagessen", 1250],
    ]);
    expect(r.mealSplit.reduce((s, m) => s + m.share, 0)).toBeCloseTo(1);
  });

  it("keeps today and the future out of averages and compares the same weekdays", () => {
    const r = buildWeeklyReview(
      input({
        today: "2026-03-11",
        entries: [
          ...week(MONDAY, [2000, 2200, 400, 9000]),
          ...week(PREV, [1800, 1800, 5000, 5000, 5000, 5000, 5000]),
        ],
      }),
    );
    expect(r.isRunning).toBe(true);
    expect(r.elapsedDays).toBe(2);
    expect(r.days.map((d) => d.state).slice(0, 4)).toEqual(["logged", "logged", "running", "future"]);
    expect(r.averages?.kcal).toBe(2100);
    expect(r.comparison).toMatchObject({ from: PREV, to: "2026-03-03" });
    expect(r.comparison?.previous).toMatchObject({ days: 2, kcal: 1800 });
    expect(r.comparison?.delta?.kcal).toBe(300);
    // Top foods cover the same finished days as the averages, not today or planned days.
    expect(r.topByKcal[0].kcal).toBe(4200);
  });

  it("has no comparison on a Monday that is still running", () => {
    const r = buildWeeklyReview(input({ today: MONDAY, entries: week(MONDAY, [500]) }));
    expect(r.elapsedDays).toBe(0);
    expect(r.comparison).toBeNull();
    expect(r.averages).toBeNull();
  });

  it("ranks top foods by kcal and protein", () => {
    const r = buildWeeklyReview(
      input({
        entries: [
          entry(MONDAY, { foodId: "oil", foodName: "Öl", kcal: 900, proteinG: 0 }),
          entry(MONDAY, { foodId: "quark", foodName: "Quark", kcal: 300, proteinG: 50 }),
          entry(addDays(MONDAY, 1), { foodId: "quark", foodName: "Quark", kcal: 300, proteinG: 50 }),
          entry(MONDAY, { foodId: null, foodName: "Kuchen", kcal: 100, proteinG: 2 }),
        ],
      }),
    );
    expect(r.topByKcal.map((f) => f.name)).toEqual(["Öl", "Quark", "Kuchen"]);
    expect(r.topByProtein.map((f) => f.name)).toEqual(["Quark", "Kuchen"]);
    expect(r.topByProtein[0]).toMatchObject({ count: 2, proteinG: 100 });
    expect(r.topByProtein[0].proteinShare).toBeCloseTo(100 / 102);
  });
});

describe("findings", () => {
  it("needs three finished days", () => {
    const r = buildWeeklyReview(input({ today: "2026-03-11", entries: week(MONDAY, [3000, 3000]) }));
    expect(r.findings).toEqual([]);
  });

  it("states being over or under the target without praise", () => {
    const over = buildWeeklyReview(input({ entries: week(MONDAY, [2500, 2500, 2500]) }));
    expect(ids(over)).toContain("calories-over");
    const under = buildWeeklyReview(input({ entries: week(MONDAY, [1400, 1400, 1400]) }));
    const f = under.findings.find((x) => x.id === "calories-under");
    expect(f?.data).toMatchObject({ avgKcal: 1400, deltaKcal: -600, days: 3 });
    expect(f?.text).toContain("Falls Einträge fehlen");
    expect(`${f?.title} ${f?.text}`).not.toMatch(/super|stark|toll|weiter so|geschafft|[–—]/i);
  });

  it("reports coverage first when most days are missing", () => {
    const r = buildWeeklyReview(input({ entries: week(MONDAY, [2000, null, 2000, null, 2000]) }));
    expect(r.findings[0]).toMatchObject({ id: "coverage", data: { loggedDays: 3, elapsedDays: 7 } });
  });

  it("finds missed protein and a weekend pattern, at most one per topic", () => {
    const entries = [
      ...week(MONDAY, [1900, 1900, 1900, 1900, 1900, 2700, 2700], { proteinG: 70 }),
      ...week(PREV, [1900, 1900, 1900, 1900, 1900, 1900, 1900], { proteinG: 130 }),
    ];
    const r = buildWeeklyReview(input({ entries }));
    expect(r.pattern?.diffKcal).toBe(800);
    expect(r.findings).toHaveLength(MAX_FINDINGS);
    expect(new Set(r.findings.map((f) => f.topic)).size).toBe(MAX_FINDINGS);
    expect(ids(r)).toContain("protein-low");
    expect(ids(r)).toContain("weekend");
    expect([...r.findings].sort((a, b) => b.score - a.score)).toEqual(r.findings);
  });

  it("needs two weekend days for a weekend finding", () => {
    const r = buildWeeklyReview(input({ entries: week(MONDAY, [1900, 1900, 1900, 1900, 1900, 3000]) }));
    expect(ids(r)).not.toContain("weekend");
  });
});

describe("weight", () => {
  const points = (weighed: IsoDate[], trend: (d: IsoDate) => number): ReviewWeightPoint[] =>
    dateRange("2026-03-01", "2026-03-15").map((date) => ({
      date,
      trend: trend(date),
      weighed: weighed.includes(date),
    }));
  const falling = (d: IsoDate) => 80 - (Number(d.slice(-2)) - 1) * 0.1;

  it("measures the trend change against the day before the week", () => {
    const r = buildWeeklyReview(
      input({ weight: points(["2026-03-01", "2026-03-04", "2026-03-12"], falling) }),
    );
    expect(r.weight).toMatchObject({ weighIns: 1 });
    expect(r.weight?.changeKg).toBeCloseTo(-0.7);
    expect(r.weight?.previousChangeKg).toBeCloseTo(-0.7);
    expect(ids(r)).toContain("weight-trend");
  });

  it("says nothing without a weigh-in in the week or before it", () => {
    expect(buildWeeklyReview(input({ weight: points(["2026-03-04"], falling) })).weight).toBeNull();
    expect(buildWeeklyReview(input({ weight: points(["2026-03-12"], falling) })).weight).toBeNull();
  });
});
