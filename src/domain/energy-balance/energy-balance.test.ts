import { describe, expect, it } from "vitest";
import { calculateCalories } from "@/domain/calories";
import type { BodyProfile, GoalSettings } from "@/domain/calories/types";
import { addDays } from "@/lib/dates";
import {
  estimateExpenditure,
  splitIncompleteDays,
  type EnergyInput,
  type ExpenditureEstimate,
} from "./estimate";
import { robustLine } from "./regression";
import { suggestTarget } from "./suggest";

const TODAY = "2026-06-30";

/** Small seeded generator (mulberry32) so failures are reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, normal };
}

interface SimOptions {
  days?: number;
  missingShare?: number;
  weighShare?: number;
  /** Standard deviation of the scale noise in kg. */
  noiseKg?: number;
  /** Day-to-day correlation of that noise (water retention). */
  rho?: number;
}

/** A person with a known expenditure who eats around it, weighs themselves and forgets days. */
function simulate(seed: number, options: SimOptions = {}) {
  const { days = 42, missingShare = 0.12, weighShare = 0.8, noiseKg = 0.5, rho = 0.4 } = options;
  const r = rng(seed);
  const expenditure = 1800 + r.uniform() * 1600;
  const meanIntake = expenditure + (r.uniform() - 0.65) * 900;
  let weight = 60 + r.uniform() * 50;
  let water = r.normal() * noiseKg;
  const input: EnergyInput & {
    intake: { date: string; kcal: number }[];
    weights: { date: string; weightKg: number }[];
  } = {
    today: TODAY,
    intake: [],
    weights: [],
  };
  for (let i = days; i >= 0; i--) {
    const date = addDays(TODAY, -i);
    water = rho * water + Math.sqrt(1 - rho * rho) * noiseKg * r.normal();
    if (r.uniform() < weighShare || i === 0) {
      const spike = r.uniform() < 0.03 ? 1.5 : 0;
      input.weights.push({ date, weightKg: Math.round((weight + water + spike) * 10) / 10 });
    }
    const eaten = meanIntake + r.normal() * 250;
    if (r.uniform() >= missingShare) input.intake.push({ date, kcal: eaten });
    weight += (eaten - expenditure) / 7700;
  }
  return { input, expenditure };
}

function study(n: number, options: SimOptions) {
  const errors: number[] = [];
  const widths: number[] = [];
  let covered = 0;
  let ok = 0;
  for (let seed = 1; seed <= n; seed++) {
    const { input, expenditure } = simulate(seed, options);
    const e = estimateExpenditure(input);
    if (e.status !== "ok") continue;
    ok++;
    errors.push(e.expenditureKcal - expenditure);
    widths.push((e.highKcal - e.lowKcal) / 2);
    if (expenditure >= e.lowKcal && expenditure <= e.highKcal) covered++;
  }
  const abs = errors.map(Math.abs).sort((a, b) => a - b);
  const sortedWidths = widths.sort((a, b) => a - b);
  return {
    ok: ok / n,
    bias: errors.reduce((a, b) => a + b, 0) / ok,
    medianError: abs[Math.floor(ok / 2)],
    p90Error: abs[Math.floor(ok * 0.9)],
    medianHalfWidth: sortedWidths[Math.floor(ok / 2)],
    coverage: covered / ok,
  };
}

describe("expenditure estimate on simulated people", () => {
  it("recovers a known expenditure from six weeks with noise and missing days", () => {
    const s = study(600, {});
    expect(s.ok).toBeGreaterThan(0.95);
    expect(Math.abs(s.bias)).toBeLessThan(30);
    expect(s.medianError).toBeLessThan(110);
    expect(s.p90Error).toBeLessThan(260);
  });

  const scenarios: [string, SimOptions][] = [
    ["six weeks", {}],
    ["four weeks", { days: 28 }],
    ["three weeks", { days: 21 }],
    ["weighing every third day", { weighShare: 0.33 }],
    ["a noisy scale with strong water drift", { noiseKg: 0.8, rho: 0.6 }],
    ["many missing days", { missingShare: 0.25 }],
  ];

  it.each(scenarios)("its 90 %% range holds the truth: %s", (_, options) => {
    expect(study(600, options).coverage).toBeGreaterThanOrEqual(0.84);
  });

  // The figures quoted in the README and in docs/architecture/energy-balance.md. A change to the
  // estimator that moves them fails here, so the documents are updated with it.
  it("reproduces the published figures", () => {
    const rows = scenarios.map(([name, options]) => {
      const s = study(600, options);
      const kcal = (value: number) => Math.round(value);
      return `${name}: median ${kcal(s.medianError)}, p90 ${kcal(s.p90Error)}, range ±${kcal(s.medianHalfWidth)}, covered ${Math.round(s.coverage * 100)} %`;
    });
    expect(rows).toMatchInlineSnapshot(`
      [
        "six weeks: median 53, p90 130, range ±158, covered 95 %",
        "four weeks: median 92, p90 226, range ±264, covered 95 %",
        "three weeks: median 138, p90 348, range ±382, covered 92 %",
        "weighing every third day: median 64, p90 179, range ±200, covered 92 %",
        "a noisy scale with strong water drift: median 102, p90 242, range ±254, covered 92 %",
        "many missing days: median 59, p90 148, range ±164, covered 95 %",
      ]
    `);
  });

  it("is not uselessly wide", () => {
    expect(study(600, {}).medianHalfWidth).toBeLessThan(300);
  });

  it("gets less certain with less data", () => {
    expect(study(300, { days: 21 }).medianHalfWidth).toBeGreaterThan(study(300, {}).medianHalfWidth * 1.3);
  });

  it("is exact without noise, and shifts with the energy balance", () => {
    for (const balance of [-600, -250, 0, 300]) {
      const days = Array.from({ length: 28 }, (_, i) => addDays(TODAY, i - 28));
      const e = estimateExpenditure({
        today: TODAY,
        intake: days.map((date) => ({ date, kcal: 2500 + balance })),
        weights: days.map((date, i) => ({ date, weightKg: 80 + (i * balance) / 7700 })),
      });
      if (e.status !== "ok") throw new Error(e.status);
      expect(e.expenditureKcal).toBeCloseTo(2500, 3);
      expect(e.weeklyChangeKg).toBeCloseTo((balance * 7) / 7700, 6);
    }
  });

  it("barely moves for a single typo on the scale", () => {
    const points = Array.from({ length: 28 }, (_, x) => ({ x, y: 80 - x * 0.05 }));
    points[26] = { x: 26, y: 88 };
    expect(robustLine(points)!.slope).toBeCloseTo(-0.05, 2);
  });
});

describe("data requirements", () => {
  const base = simulate(7, { missingShare: 0, weighShare: 1 }).input;
  const missingKinds = (e: ExpenditureEstimate) =>
    e.status === "insufficient" ? e.missing.map((m) => m.kind) : [];

  it("lists everything that is missing for an empty diary", () => {
    const e = estimateExpenditure({ today: TODAY, intake: [], weights: [] });
    expect(missingKinds(e)).toEqual(["usable_days", "weigh_ins", "weigh_in_span", "recent_weigh_in"]);
  });

  it("names the exact shortfall", () => {
    const from = addDays(TODAY, -10);
    const e = estimateExpenditure({
      today: TODAY,
      intake: base.intake.filter((d) => d.date >= from),
      weights: base.weights.filter((w) => w.date >= from),
    });
    expect(e).toMatchObject({
      status: "insufficient",
      missing: [
        { kind: "usable_days", have: 10, need: 14 },
        { kind: "weigh_in_span", haveDays: 10, needDays: 14 },
      ],
    });
  });

  it("asks for a fresh weigh-in", () => {
    const e = estimateExpenditure({
      ...base,
      weights: base.weights.filter((w) => w.date < addDays(TODAY, -12)),
    });
    expect(missingKinds(e)).toEqual(["recent_weigh_in"]);
  });

  it("asks for better coverage when the diary is patchy", () => {
    const e = estimateExpenditure({ ...base, intake: base.intake.filter((_, i) => i % 2 === 0) });
    expect(missingKinds(e)).toContain("coverage");
  });

  it("ignores an old patchy stretch before a well kept one", () => {
    const recent = addDays(TODAY, -20);
    const e = estimateExpenditure({
      ...base,
      intake: base.intake.filter((d, i) => d.date >= recent || i % 6 === 0),
    });
    expect(e.status).toBe("ok");
    expect(e.from! > addDays(TODAY, -35)).toBe(true);
  });

  it("leaves out today and unfinished days", () => {
    const unfinished = addDays(TODAY, -3);
    const intake = base.intake.map((d) =>
      d.date === unfinished || d.date === TODAY ? { ...d, kcal: 350 } : d,
    );
    const e = estimateExpenditure({ ...base, intake });
    expect(e.incompleteDates).toEqual([unfinished]);
    expect(e.to).toBe(addDays(TODAY, -1));
    expect(e.usableDays).toBe(41);
  });

  it("judges unfinished days against the person's own eating", () => {
    const days = [2800, 2900, 3000, 1200, 500].map((kcal, i) => ({ date: addDays(TODAY, -i - 1), kcal }));
    expect(splitIncompleteDays(days).incomplete.map((d) => d.kcal)).toEqual([1200, 500]);
  });

  it("refuses numbers no body can produce", () => {
    const weights = base.weights.map((w, i) => ({ date: w.date, weightKg: 120 - i }));
    expect(estimateExpenditure({ ...base, weights }).status).toBe("implausible");
  });
});

describe("target suggestion", () => {
  const body: BodyProfile = {
    ageYears: 33,
    sex: "male",
    heightCm: 180,
    weightKg: 84,
    activityLevel: "moderate",
  };
  const goal: GoalSettings = { type: "lose", pace: "moderate" };
  const formula = calculateCalories(body, goal);

  const estimate = (expenditureKcal: number, halfWidth = 150): ExpenditureEstimate => ({
    status: "ok",
    from: addDays(TODAY, -42),
    to: addDays(TODAY, -1),
    usableDays: 40,
    incompleteDates: [],
    weighIns: 30,
    expenditureKcal,
    lowKcal: expenditureKcal - halfWidth,
    highKcal: expenditureKcal + halfWidth,
    meanIntakeKcal: expenditureKcal - 400,
    weeklyChangeKg: -0.36,
  });
  const suggest = (patch: Partial<Parameters<typeof suggestTarget>[0]>) =>
    suggestTarget({
      estimate: estimate(3000),
      formula,
      body,
      goal,
      currentTargetKcal: 2300,
      addedActivityKcal: 0,
      ...patch,
    });

  it("never suggests less than the formula maintenance to somebody who gets no deficit", () => {
    const thin = { ...body, heightCm: 180, weightKg: 55 };
    const result = suggest({ body: thin, estimate: estimate(1800), currentTargetKcal: 2600 });
    expect(result).toMatchObject({ status: "available" });
    if (result.status === "available")
      expect(result.targetKcal).toBeGreaterThanOrEqual(Math.round(formula.tdee / 10) * 10);
  });

  it("applies the goal's pace to the measured expenditure", () => {
    expect(suggest({})).toMatchObject({ status: "available", targetKcal: 2500, differenceKcal: 200 });
  });

  it("does not count added activity twice", () => {
    // 3000 measured, 300 of it is added back through the activity log: base 2700 − 500.
    const s = suggest({ addedActivityKcal: 300, currentTargetKcal: 2000 });
    expect(s).toMatchObject({ status: "available", targetKcal: 2200, baseExpenditureKcal: 2700 });
  });

  it("keeps the deficit cap and the safety floor", () => {
    const low = suggest({ estimate: estimate(1900), goal: { type: "lose", pace: "fast" } });
    expect(low).toMatchObject({ status: "available", targetKcal: formula.floorKcal, floorApplied: true });
  });

  it("never goes below the absolute minimum, also when maintaining", () => {
    const s = suggest({ estimate: estimate(1100), goal: { type: "maintain" } });
    expect(s).toMatchObject({ status: "available", targetKcal: 1500 });
  });

  it.each([
    [{ estimate: estimate(3000, 350) }, "range_too_wide"],
    [{ estimate: estimate(2850) }, "difference_too_small"],
    [{ formula: null }, "profile_incomplete"],
    [{ currentTargetKcal: null }, "no_current_target"],
  ])("stays quiet: %#", (patch, reason) => {
    expect(suggest(patch)).toEqual({ status: "none", reason });
  });
});
