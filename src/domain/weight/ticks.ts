/** Step widths a reader can count in, in kg. */
const STEPS = [0.5, 1, 2, 5, 10, 20, 50];
const MAX_INTERVALS = 5;

/**
 * Evenly spaced axis ticks around the values from `min` to `max`. The first and last tick are the
 * domain, so no gap on the axis is uneven.
 */
export function weightTicks(min: number, max: number): number[] {
  for (const step of STEPS) {
    const from = Math.floor(min / step);
    const to = Math.max(from + 1, Math.ceil(max / step));
    if (to - from <= MAX_INTERVALS || step === STEPS.at(-1)) {
      return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
    }
  }
  return [min, max];
}
