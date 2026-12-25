import { describe, expect, it } from "vitest";

import { weightTicks } from "./ticks";

describe("weightTicks", () => {
  it("steps evenly and rounds the ends outwards", () => {
    expect(weightTicks(69.3, 70.9)).toEqual([69, 69.5, 70, 70.5, 71]);
    expect(weightTicks(67.4, 70.9)).toEqual([67, 68, 69, 70, 71]);
    expect(weightTicks(68, 75.5)).toEqual([68, 70, 72, 74, 76]);
    expect(weightTicks(62, 81)).toEqual([60, 65, 70, 75, 80, 85]);
  });

  it("keeps widening the step for very long ranges", () => {
    const ticks = weightTicks(60, 140);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks[0]).toBeLessThanOrEqual(60);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(140);
  });

  it("spans at least one step when every value is the same", () => {
    expect(weightTicks(70, 70)).toEqual([70, 70.5]);
  });
});
