# Adaptive expenditure ("Verbrauch")

The formula target (`calorie-engine.md`) predicts expenditure from body data and a chosen activity
level. This module measures it from what actually happened: the food diary and the scale.

| Layer         | Path                                            |
| ------------- | ----------------------------------------------- |
| Domain (pure) | `src/domain/energy-balance/**`                  |
| Service       | `src/server/services/energy-balance`            |
| Server action | `src/app/(app)/progress/expenditure-actions.ts` |

## Principle

```
expenditure = mean daily intake − energy stored per day
stored energy per day = weight trend (kg/day) × 7700 kcal/kg
```

Losing weight makes the second term negative, so expenditure is above intake.

## Which data counts

- **Window:** up to 42 days before today. Intake and weight cover the same window. It starts on the
  earliest logged day from which at least 14 usable days and 70 % coverage are reached, so an old
  patchy stretch does not block a well kept recent one.
- **Today's intake is excluded**, the day is still running. Today's weigh-in counts, because it
  reflects the days up to yesterday.
- **Unfinished days are excluded:** less than 600 kcal, or less than half of the person's median
  logged day. Someone who really fasted that day loses it too; counting a half logged day as a full
  one would be the larger error.

## Minimum data

| Requirement            | Value               | Why                                       |
| ---------------------- | ------------------- | ----------------------------------------- |
| Usable diary days      | 14                  | Averages out weekdays and weekends twice. |
| Coverage of the window | 70 %                | Unlogged days are rarely random.          |
| Weigh-ins              | 6                   | Enough to tell a trend from scatter.      |
| First to last weigh-in | 14 days             | Shorter spans are dominated by water.     |
| Latest weigh-in        | at most 10 days old | The trend must reach the present.         |

Otherwise the result is `insufficient` with a typed list of exactly what is missing
(`usable_days`, `coverage`, `weigh_ins`, `weigh_in_span`, `recent_weigh_in`). A result below 900 or
above 6000 kcal is reported as `implausible`.

## Trend and uncertainty

The weight slope comes from a Huber M-estimator (Huber 1964; iteratively reweighted least squares,
scale from the median absolute deviation, k = 1.345) on the raw weigh-ins, not on a smoothed series:
smoothing first would hide the scatter the standard error is computed from.

The range is a 90 % interval (Student t, n − 2 degrees of freedom) from three terms added in
quadrature:

1. **Trend:** Huber's asymptotic standard error with its small sample correction, widened by
   √((1+ρ)/(1−ρ)) because body water drifts over several days. ρ is the estimated day-to-day
   correlation, at least 0.3, raised to the power of the median gap between weigh-ins.
2. **Unlogged days:** standard error of the mean intake with finite population correction.
3. **Energy density:** 15 % of the stored energy term.

It is never narrower than ± 100 kcal.

## Simulation results

`energy-balance.test.ts` simulates 600 people per scenario with known expenditure (1800 to 3400 kcal),
daily intake noise of 250 kcal, correlated scale noise (0.5 kg, ρ 0.4), occasional outliers and
12 % unlogged days.

| Scenario                    | Median error | 90th percentile | Median range (±) | Truth inside range |
| --------------------------- | ------------ | --------------- | ---------------- | ------------------ |
| 42 days                     | 53           | 130             | 158              | 95 %               |
| 28 days                     | 92           | 226             | 264              | 95 %               |
| 21 days                     | 138          | 348             | 382              | 92 %               |
| Weighing every third day    | 64           | 179             | 200              | 92 %               |
| Noisy scale (0.8 kg, ρ 0.6) | 102          | 242             | 254              | 92 %               |
| 25 % unlogged days          | 59           | 148             | 164              | 95 %               |

The bias stays below 10 kcal. The tests require a 90th percentile error under 260 kcal and at least
84 % coverage in six weeks. These numbers describe the estimator under the simulated assumptions,
not its accuracy for real people.

## Target suggestion

`suggestTarget` passes the measured expenditure into `computeCalorieTarget` (the same pace, 25 %
deficit cap and safety floor as the formula target; only TDEE is replaced). In addition the result is
never below the absolute minimum by sex, nor, when losing weight, below the floor the formula gives.
A low measurement is often a sign of incomplete logging and must not lower that floor.

No suggestion when:

| `reason`               | Meaning                                     |
| ---------------------- | ------------------------------------------- |
| `no_estimate`          | Not enough or implausible data.             |
| `profile_incomplete`   | BMR unknown, so no safety floor.            |
| `no_current_target`    | No default goal profile yet.                |
| `range_too_wide`       | Range wider than ± 300 kcal.                |
| `difference_too_small` | Less than 100 kcal from the current target. |

### Activity is counted once

The measurement already contains every workout. When the user adds activity calories to the daily
budget, the mean logged activity per day of the window is taken out of the expenditure before pace
and floor are applied. Base target plus logged activity then matches the measurement on average.

### Accepting

`acceptSuggestedTarget` recomputes the suggestion and applies it only if it still equals the value
the user saw (`CONFLICT` otherwise). It updates the default goal profile through the goals service,
keeps the macro mode and refreshes targets from today on. Past days stay frozen. Additional day
profiles (training day, rest day) keep their own targets.

## Limits

- **7700 kcal/kg** is a rule of thumb (Wishnofsky, _Am J Clin Nutr_ 1958;6:542-546). The energy content
  of weight change depends on the fat and lean share and on the person (Forbes, _Ann N Y Acad Sci_
  2000;904:359-365; Hall, _Int J Obes_ 2008;32:573-576).
- **Water and glycogen:** in the first weeks of a diet or after a change in carbohydrate or salt
  intake the scale moves faster than the energy stores, which overstates expenditure.
- **Logging error:** people tend to report less than they eat (Lichtman et al., _N Engl J Med_
  1992;327:1893-1898). A consistent bias shifts the expenditure by the same amount, so the suggested
  target stays right in the user's own logged units, but the expenditure figure itself is not a
  physiological measurement. The range does not cover this.
- **Change over time:** expenditure adapts while dieting; the window reflects the recent past.
- The result is an estimate, not medical advice.

## Using it from the UI

```ts
getEnergyBalance(ctx, { today? }): Promise<EnergyBalanceReport>
// { today, estimate, formula, currentTargetKcal, addsActivityCalories, suggestion }
acceptSuggestedTargetAction({ targetKcal }): Promise<ActionResult<{ targetKcal: number }>>
```

`estimate.status` is `insufficient` (with `missing`), `implausible` or `ok` (with `expenditureKcal`,
`lowKcal`, `highKcal`, `meanIntakeKcal`, `weeklyChangeKg`, `from`, `to`, `usableDays`, `weighIns`,
`incompleteDates`). Values are unrounded; round to 10 kcal for display and label them as estimates.
