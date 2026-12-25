/**
 * Robust straight-line fit for noisy scale readings (Huber M-estimator, Huber 1964), solved by
 * iteratively reweighted least squares, with a standard error for the slope. A single reading
 * after a salty dinner or a typo moves the fit far less than in ordinary least squares.
 */

/** Huber tuning constant: 95 % efficiency when the noise is in fact normal. */
const HUBER_K = 1.345;
/** Scales are read to 0.1 kg: never assume less noise than that (kg). */
const MIN_SCALE = 0.1;
const MAX_ITERATIONS = 50;

/**
 * Body water drifts over several days, so neighbouring readings are not independent and the
 * textbook standard error is too optimistic. Day-to-day correlation is estimated, but never
 * assumed to be below the floor.
 */
const AUTOCORRELATION = { floor: 0.3, ceiling: 0.8 } as const;

export interface Point {
  /** Days since an arbitrary origin. */
  x: number;
  y: number;
}

export interface RobustFit {
  /** y units per day. */
  slope: number;
  intercept: number;
  /** Standard error of the slope, including the autocorrelation correction. */
  slopeSe: number;
  /** Degrees of freedom (n − 2). */
  df: number;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function weightedLine(points: readonly Point[], w: readonly number[]) {
  let sw = 0;
  let sx = 0;
  let sy = 0;
  points.forEach((p, i) => {
    sw += w[i];
    sx += w[i] * p.x;
    sy += w[i] * p.y;
  });
  const mx = sx / sw;
  const my = sy / sw;
  let num = 0;
  let den = 0;
  points.forEach((p, i) => {
    num += w[i] * (p.x - mx) * (p.y - my);
    den += w[i] * (p.x - mx) ** 2;
  });
  const slope = den > 0 ? num / den : 0;
  return { slope, intercept: my - slope * mx };
}

/** Lag-1-day correlation of the residuals, from readings on consecutive days. */
function dayCorrelation(points: readonly Point[], residuals: readonly number[]): number {
  let num = 0;
  let pairs = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].x - points[i - 1].x === 1) {
      num += residuals[i] * residuals[i - 1];
      pairs++;
    }
  }
  const variance = residuals.reduce((a, r) => a + r * r, 0) / residuals.length;
  if (pairs < 5 || variance === 0) return 0.5;
  const raw = num / pairs / variance;
  // Residuals of a fitted line understate the correlation in small samples.
  const corrected = raw + (1 + 4 * raw) / points.length;
  return Math.min(AUTOCORRELATION.ceiling, Math.max(AUTOCORRELATION.floor, corrected));
}

/**
 * Fits y = intercept + slope · x. Needs at least 3 points at 2 or more distinct x, otherwise null.
 * `points` must be sorted by x.
 */
export function robustLine(points: readonly Point[]): RobustFit | null {
  const n = points.length;
  if (n < 3 || points[0].x === points[n - 1].x) return null;

  let weights = points.map(() => 1);
  let fit = weightedLine(points, weights);
  let residuals: number[] = [];
  let scale = MIN_SCALE;

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
    residuals = points.map((p) => p.y - fit.intercept - fit.slope * p.x);
    // Median absolute deviation, scaled to match the standard deviation of normal noise.
    scale = Math.max(MIN_SCALE, 1.4826 * median(residuals.map(Math.abs)));
    weights = residuals.map((r) => Math.min(1, (HUBER_K * scale) / Math.abs(r)));
    const next = weightedLine(points, weights);
    const moved = Math.abs(next.slope - fit.slope);
    fit = next;
    if (moved < 1e-10) break;
  }
  residuals = points.map((p) => p.y - fit.intercept - fit.slope * p.x);

  // Huber's asymptotic variance with its small-sample correction (Huber 1981, ch. 7).
  const limit = HUBER_K * scale;
  const psi = residuals.map((r) => Math.max(-limit, Math.min(limit, r)));
  const inside = Math.max(0.3, residuals.filter((r) => Math.abs(r) <= limit).length / n);
  const correction = 1 + (2 / n) * ((1 - inside) / inside);
  const meanX = points.reduce((a, p) => a + p.x, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.x - meanX) ** 2, 0);
  const variance = (correction ** 2 * (psi.reduce((a, v) => a + v * v, 0) / (n - 2))) / inside ** 2 / sxx;

  // Weekly weigh-ins are nearly independent, daily ones are not.
  const gap = median(points.slice(1).map((p, i) => p.x - points[i].x));
  const rho = dayCorrelation(points, residuals) ** Math.max(1, gap);
  const inflation = Math.sqrt((1 + rho) / (1 - rho));

  return { ...fit, slopeSe: Math.sqrt(variance) * inflation, df: n - 2 };
}

/** Two-sided 90 % quantile of Student's t (t₀.₉₅), rounded up between the tabulated points. */
export function tQuantile90(df: number): number {
  const table: [number, number][] = [
    [1, 6.31],
    [2, 2.92],
    [3, 2.35],
    [4, 2.13],
    [5, 2.02],
    [6, 1.94],
    [7, 1.89],
    [8, 1.86],
    [9, 1.83],
    [10, 1.81],
    [12, 1.78],
    [15, 1.75],
    [20, 1.72],
    [30, 1.7],
    [60, 1.67],
  ];
  let value = table[0][1];
  for (const [d, t] of table) if (df >= d) value = t;
  return value;
}
