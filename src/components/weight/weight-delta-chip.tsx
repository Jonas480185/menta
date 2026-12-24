import type { TrendDirection } from "@/domain/weight";
import { cn } from "@/lib/utils";

import { changeLabel } from "./copy";

/** Neutral delta chip: mint when the change points towards the goal, grey otherwise (never red). */
export function WeightDeltaChip({
  kg,
  days,
  direction,
  className,
}: {
  kg: number | null;
  days: number;
  direction?: TrendDirection | null;
  className?: string;
}) {
  if (kg === null) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-xs px-1.5 py-0.5 text-caption tabular",
        direction === "towards" ? "bg-primary-soft text-primary-strong" : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {changeLabel(kg, days)}
    </span>
  );
}
