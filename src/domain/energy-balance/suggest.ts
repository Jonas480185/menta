import { computeCalorieTarget, safetyFloorKcal } from "@/domain/calories/target";
import { SAFETY } from "@/domain/calories/constants";
import { deficitBlock } from "@/domain/calories/eligibility";
import type { BodyProfile, CalorieCalculation, CalorieWarning, GoalSettings } from "@/domain/calories/types";
import { ENERGY_BALANCE } from "./constants";
import type { ExpenditureEstimate } from "./estimate";

export interface SuggestionInput {
  estimate: ExpenditureEstimate;
  /** The formula calculation for the same person; null while body data is incomplete. */
  formula: CalorieCalculation | null;
  body: BodyProfile | null;
  goal: GoalSettings;
  /** Calorie target of the default goal profile. */
  currentTargetKcal: number | null;
  /**
   * Mean logged activity kcal per day of the window, but only when the app adds activity to the
   * daily budget; otherwise 0.
   */
  addedActivityKcal: number;
}

export type SuggestionBlocker =
  | "no_estimate"
  | "profile_incomplete"
  | "no_current_target"
  | "range_too_wide"
  | "difference_too_small";

export type TargetSuggestion =
  | { status: "none"; reason: SuggestionBlocker }
  | {
      status: "available";
      /** New base target (before any activity is added back), rounded to 10 kcal. */
      targetKcal: number;
      currentTargetKcal: number;
      /** targetKcal − currentTargetKcal. */
      differenceKcal: number;
      /** Measured expenditure without the activity the app adds separately. */
      baseExpenditureKcal: number;
      addedActivityKcal: number;
      /** True when the safety floor raised the target. */
      floorApplied: boolean;
      warnings: CalorieWarning[];
    };

/**
 * Turns a measured expenditure into a target through the same pace, deficit cap and safety floor
 * rules as the formula target.
 *
 * Activity is counted once: the measurement already contains every workout, so when the budget
 * also adds logged activity, its daily mean is taken out of the base target first.
 */
export function suggestTarget(input: SuggestionInput): TargetSuggestion {
  const { estimate, formula, body, goal, currentTargetKcal, addedActivityKcal } = input;
  if (estimate.status !== "ok") return { status: "none", reason: "no_estimate" };
  if (!formula || !body) return { status: "none", reason: "profile_incomplete" };
  if (currentTargetKcal === null) return { status: "none", reason: "no_current_target" };
  if ((estimate.highKcal - estimate.lowKcal) / 2 > ENERGY_BALANCE.maxHalfWidthForSuggestionKcal) {
    return { status: "none", reason: "range_too_wide" };
  }

  const baseExpenditureKcal = estimate.expenditureKcal - addedActivityKcal;
  const calc = computeCalorieTarget({
    calculatorId: formula.calculatorId,
    bmr: formula.bmr,
    profile: body,
    goal,
    tdee: baseExpenditureKcal,
  });

  // A low measurement (often a sign of incomplete logging) must not pull the target below the
  // floor this person would get from the formula.
  // Without a deficit on offer, a low measurement must not create one through the back door.
  const block = deficitBlock({ ...body, targetWeightKg: goal.type === "lose" ? goal.targetWeightKg : null });
  const floor = Math.max(
    SAFETY.minTargetKcal[body.sex],
    block ? Math.round(formula.tdee / 10) * 10 : 0,
    goal.type === "lose" ? safetyFloorKcal(body, formula.bmr, formula.tdee) : 0,
  );
  const targetKcal = Math.max(floor, calc.target);
  const differenceKcal = targetKcal - currentTargetKcal;
  if (Math.abs(differenceKcal) < ENERGY_BALANCE.minTargetDifferenceKcal) {
    return { status: "none", reason: "difference_too_small" };
  }
  return {
    status: "available",
    targetKcal,
    currentTargetKcal,
    differenceKcal,
    baseExpenditureKcal,
    addedActivityKcal,
    floorApplied: calc.floorApplied || targetKcal > calc.target,
    warnings: calc.warningDetails,
  };
}
