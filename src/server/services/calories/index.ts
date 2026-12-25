/** Calorie service. Pure math lives in @/domain/calories. Docs: docs/architecture/calorie-engine.md */
export {
  assertTargetAllowed,
  calculateCaloriesForUser,
  noDeficitFor,
  type NoDeficit,
  recalculateAndStore,
  type CalorieOverrides,
  type UserCalorieCalculation,
} from "./calculate";
