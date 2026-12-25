/** Adaptive expenditure: pure, framework-free. Docs: docs/architecture/energy-balance.md */
export { requirementChecklist, type Requirement } from "./checklist";
export { ENERGY_BALANCE } from "./constants";
export {
  estimateExpenditure,
  splitIncompleteDays,
  type EnergyInput,
  type ExpenditureEstimate,
  type IntakeDay,
  type MissingData,
  type ObservedData,
} from "./estimate";
export {
  suggestTarget,
  type SuggestionBlocker,
  type SuggestionInput,
  type TargetSuggestion,
} from "./suggest";
