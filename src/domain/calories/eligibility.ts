/** Who gets no calorie deficit, whatever goal is chosen. Pure, shared by forms and the engine. */
import { BODY_LIMITS } from "./constants";

/** Lower end of the WHO normal range. */
export const MIN_HEALTHY_BMI = 18.5;

/** What the forms accept as body data and targets; the engine's own limits are wider. */
export const INPUT_LIMITS = {
  ageYears: { min: 14, max: 120 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
  kcal: { min: 800, max: 10_000 },
} as const;

export type DeficitBlock = "minor" | "underweight" | "target_underweight";

const bmi = (weightKg: number, heightCm: number) => weightKg / (heightCm / 100) ** 2;

/** Lowest weight that is still in the normal range for this height, to one decimal. */
export function lowestHealthyWeightKg(heightCm: number): number {
  return Math.ceil(MIN_HEALTHY_BMI * (heightCm / 100) ** 2 * 10) / 10;
}

/** Why losing weight is not offered, or null. Unknown values are not held against anyone. */
export function deficitBlock(input: {
  ageYears?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  targetWeightKg?: number | null;
}): DeficitBlock | null {
  const { ageYears, heightCm, weightKg, targetWeightKg } = input;
  if (ageYears != null && ageYears < BODY_LIMITS.adultAgeYears.min) return "minor";
  if (!heightCm) return null;
  if (weightKg && bmi(weightKg, heightCm) < MIN_HEALTHY_BMI) return "underweight";
  if (targetWeightKg && bmi(targetWeightKg, heightCm) < MIN_HEALTHY_BMI) return "target_underweight";
  return null;
}

export const DEFICIT_BLOCK_MESSAGES: Record<DeficitBlock, string> = {
  minor:
    "Unter 18 Jahren planen wir kein Kaloriendefizit. Im Wachstum braucht der Körper genug Energie. Wir rechnen mit „Gewicht halten“.",
  underweight:
    "Dein Gewicht liegt unter dem Normalbereich (BMI unter 18,5). Deshalb planen wir kein Defizit und rechnen mit „Gewicht halten“.",
  target_underweight:
    "Dein Zielgewicht läge unter dem Normalbereich (BMI unter 18,5). Deshalb planen wir kein Defizit und rechnen mit „Gewicht halten“.",
};
