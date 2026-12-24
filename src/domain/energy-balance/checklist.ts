import { ENERGY_BALANCE } from "./constants";
import type { ExpenditureEstimate, MissingData } from "./estimate";

export interface Requirement {
  kind: MissingData["kind"];
  done: boolean;
  /** 0 to 1; 1 once done. */
  progress: number;
  /** Current and required value, where a count says something. */
  have: number | null;
  need: number;
}

type Insufficient = Extract<ExpenditureEstimate, { status: "insufficient" }>;

/** Every data requirement of an estimate, met or not, so progress is visible. */
export function requirementChecklist(estimate: Insufficient): Requirement[] {
  const missing = <K extends MissingData["kind"]>(kind: K) =>
    estimate.missing.find((m): m is Extract<MissingData, { kind: K }> => m.kind === kind);
  const share = (have: number, need: number) => Math.min(1, Math.max(0, have / need));
  const counted = (kind: "usable_days" | "weigh_ins", have: number, need: number): Requirement => {
    const done = !missing(kind);
    return { kind, done, progress: done ? 1 : share(have, need), have: Math.min(have, need), need };
  };

  // Without a single usable day there is no observed span, so coverage cannot count as met.
  const coverage = missing("coverage");
  const coverageDone = !coverage && estimate.from !== null;
  const span = missing("weigh_in_span");
  const recent = missing("recent_weigh_in");

  return [
    counted("usable_days", estimate.usableDays, ENERGY_BALANCE.minUsableDays),
    {
      kind: "coverage",
      done: coverageDone,
      progress: coverageDone ? 1 : share(coverage?.have ?? 0, ENERGY_BALANCE.minCoverage),
      have: coverage?.have ?? null,
      need: ENERGY_BALANCE.minCoverage,
    },
    counted("weigh_ins", estimate.weighIns, ENERGY_BALANCE.minWeighIns),
    {
      kind: "weigh_in_span",
      done: !span,
      progress: span ? share(span.haveDays, span.needDays) : 1,
      have: span?.haveDays ?? null,
      need: ENERGY_BALANCE.minWeighInSpanDays,
    },
    {
      kind: "recent_weigh_in",
      done: !recent,
      progress: recent ? 0 : 1,
      have: null,
      need: ENERGY_BALANCE.maxWeighInAgeDays,
    },
  ];
}
