import { describe, expect, it } from "vitest";
import { requirementChecklist } from "./checklist";
import { estimateExpenditure } from "./estimate";
import { addDays } from "@/lib/dates";

const today = "2026-03-18";
const run = (days: number, weighIns: number) => {
  const estimate = estimateExpenditure({
    today,
    intake: Array.from({ length: days }, (_, i) => ({ date: addDays(today, -i - 1), kcal: 2000 })),
    weights: Array.from({ length: weighIns }, (_, i) => ({ date: addDays(today, -i), weightKg: 70 })),
  });
  if (estimate.status !== "insufficient") throw new Error("expected too little data");
  return requirementChecklist(estimate);
};

describe("requirementChecklist", () => {
  it("lists all five requirements as open for a new user", () => {
    const list = run(0, 0);
    expect(list).toHaveLength(5);
    expect(list.every((r) => !r.done)).toBe(true);
    expect(list.map((r) => r.progress)).toEqual([0, 0, 0, 0, 0]);
  });

  it("shows partial progress next to what is already met", () => {
    const list = run(10, 3);
    expect(list.find((r) => r.kind === "usable_days")).toMatchObject({ done: false, have: 10, need: 14 });
    expect(list.find((r) => r.kind === "coverage")?.done).toBe(true);
    expect(list.find((r) => r.kind === "weigh_ins")).toMatchObject({ done: false, have: 3, progress: 0.5 });
    expect(list.find((r) => r.kind === "recent_weigh_in")?.done).toBe(true);
  });
});
