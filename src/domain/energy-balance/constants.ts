/**
 * Parameters of the adaptive expenditure estimate. Every number is justified in
 * docs/architecture/energy-balance.md: change both together.
 */
export const ENERGY_BALANCE = {
  /** Look back at most this many days before today: enough data to see a trend, still "now". */
  maxWindowDays: 42,
  /** Minimum days with a usable food diary. */
  minUsableDays: 14,
  /** Minimum share of the observed days that have a usable diary. */
  minCoverage: 0.7,
  /** Minimum weigh-ins inside the window. */
  minWeighIns: 6,
  /** Minimum days between the first and the last of those weigh-ins. */
  minWeighInSpanDays: 14,
  /** The latest weigh-in may be at most this many days old. */
  maxWeighInAgeDays: 10,

  /** A day below this is never taken as a full day of eating (kcal). */
  incompleteDayAbsoluteKcal: 600,
  /** A day below this share of the person's median logged day is taken as unfinished. */
  incompleteDayShareOfMedian: 0.5,

  /** Relative standard uncertainty of the 7700 kcal/kg conversion. */
  energyDensityUncertainty: 0.15,
  /** The range is never claimed to be narrower than ± this (kcal). */
  minHalfWidthKcal: 100,
  /** Estimates outside these limits point to broken data, not to a metabolism. */
  plausibleKcal: { min: 900, max: 6000 },

  /** No target suggestion when the range is wider than ± this (kcal). */
  maxHalfWidthForSuggestionKcal: 300,
  /** No target suggestion when it differs by less than this from the current target (kcal). */
  minTargetDifferenceKcal: 100,
} as const;
