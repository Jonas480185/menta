import { describe, expect, it } from "vitest";
import { bucketIntake, scaleDayBar, summarizeIntake, type IntakeDayTotals } from ".";

const target = { kcal: 2000, proteinG: 120, carbsG: 220, fatG: 70 };
const day = (date: string, kcal: number, proteinG = 100, withTarget = true): IntakeDayTotals => ({
  date,
  kcal,
  proteinG,
  carbsG: 200,
  fatG: 60,
  target: withTarget ? target : null,
});

describe("summarizeIntake", () => {
  it("averages logged days and counts days near the budget", () => {
    const summary = summarizeIntake([
      day("2026-03-01", 2100, 130),
      day("2026-03-02", 1500),
      day("2026-03-03", 2400),
    ]);
    expect(summary).toMatchObject({ days: 3, kcal: 2000, targetDays: 3, nearDays: 1, proteinHitDays: 1 });
    expect(summary.target?.kcal).toBe(2000);
  });

  it("has no target without goals and no averages without days", () => {
    expect(summarizeIntake([day("2026-03-01", 1800, 90, false)]).target).toBeNull();
    expect(summarizeIntake([])).toMatchObject({ days: 0, kcal: 0, target: null });
  });
});

describe("bucketIntake", () => {
  const days = [day("2026-03-03", 1800), day("2026-03-04", 2200), day("2026-03-10", 2000)];

  it("keeps one bucket per day, empty ones without values", () => {
    const buckets = bucketIntake(days, "2026-03-02", "2026-03-04", "day");
    expect(buckets.map((b) => b.kcal)).toEqual([null, 1800, 2200]);
  });

  it("averages the logged days of a week and clips to the span", () => {
    const buckets = bucketIntake(days, "2026-03-04", "2026-03-10", "week");
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toMatchObject({ from: "2026-03-04", to: "2026-03-08", loggedDays: 1, kcal: 2200 });
    expect(buckets[1]).toMatchObject({ from: "2026-03-09", to: "2026-03-10", kcal: 2000 });
  });

  it("groups by calendar month", () => {
    const buckets = bucketIntake(days, "2026-02-27", "2026-03-10", "month");
    expect(buckets.map((b) => [b.from, b.loggedDays])).toEqual([
      ["2026-02-27", 0],
      ["2026-03-01", 3],
    ]);
  });
});

describe("scaleDayBar", () => {
  it("places meals on the shared scale and splits the one crossing the budget", () => {
    const bar = scaleDayBar(
      [
        { id: "a", kcal: 1500 },
        { id: "b", kcal: 1000 },
      ],
      2000,
      4000,
    );
    expect(bar.mark).toBe(0.5);
    expect(bar.segments).toEqual([
      { id: "a", start: 0, width: 0.375, within: 1 },
      { id: "b", start: 0.375, width: 0.25, within: 0.5 },
    ]);
  });

  it("works without a budget and skips empty meals", () => {
    const bar = scaleDayBar(
      [
        { id: "a", kcal: 0 },
        { id: "b", kcal: 500 },
      ],
      null,
      1000,
    );
    expect(bar).toEqual({ mark: null, segments: [{ id: "b", start: 0, width: 0.5, within: 1 }] });
  });
});
