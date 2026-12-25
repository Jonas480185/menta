"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import { setDailyStepsAction } from "@/app/(app)/activity/actions";
import { IconButton } from "@/components/ui/icon-button";
import { toast } from "@/components/ui/sonner";
import { ACTIVITY_LIMITS } from "@/domain/activity";
import type { IsoDate } from "@/lib/dates";
import { formatKcal, formatNumber } from "@/lib/format";

import { ValueSheet } from "./value-sheet";

export interface StepsRowProps {
  date: IsoDate;
  steps: number;
  stepGoal: number;
  /** Net kcal of the steps: informational only, never added to the budget. */
  stepsKcalEstimate: number;
  weightIsFallback: boolean;
}

/**
 * Steps of the day against the goal, with an edit sheet (manual entry, see
 * docs/architecture/activity-integrations.md).
 */
export function StepsRow({ date, steps, stepGoal, stepsKcalEstimate, weightIsFallback }: StepsRowProps) {
  const [editOpen, setEditOpen] = useState(false);
  const reached = stepGoal > 0 && steps >= stepGoal;

  return (
    <div className="flex items-center gap-3 border-y border-border py-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 tabular" aria-live="polite">
          <span className="text-headline">{formatNumber(steps)}</span>
          <span className="text-body-sm text-muted-foreground">
            {stepGoal > 0 ? `von ${formatNumber(stepGoal)} Schritten` : "Schritte"}
          </span>
        </p>
        {stepGoal > 0 && (
          <div
            role="progressbar"
            aria-label="Schritte"
            aria-valuemin={0}
            aria-valuemax={stepGoal}
            aria-valuenow={Math.min(steps, stepGoal)}
            className="mt-2 h-1 overflow-hidden rounded-full bg-band-free"
          >
            <div
              className="h-full rounded-full bg-activity transition-[width] duration-300"
              style={{ width: `${Math.min(1, steps / stepGoal) * 100}%` }}
            />
          </div>
        )}
        <p className="mt-1.5 text-caption text-muted-foreground">
          {steps === 0
            ? "Noch keine Schritte eingetragen."
            : `${reached ? "Schrittziel erreicht. " : ""}Etwa ${formatKcal(Math.round(stepsKcalEstimate))}${
                weightIsFallback ? " bei angenommenen 70 kg" : ""
              }, zählt nicht zum Budget.`}
        </p>
      </div>
      <IconButton
        label="Schritte bearbeiten"
        className="rounded-control text-primary-strong"
        onClick={() => setEditOpen(true)}
      >
        <Pencil />
      </IconButton>

      <ValueSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        title="Schritte"
        description="Alltagsschritte fließen nicht ins Kalorienbudget, sie stecken bereits in deinem Aktivitätslevel."
        label="Schritte"
        unit="Schritte"
        initialValue={steps}
        min={ACTIVITY_LIMITS.steps.min}
        max={ACTIVITY_LIMITS.steps.max}
        step={100}
        submitLabel="Speichern"
        onSubmit={(value) => setDailyStepsAction({ date, steps: value })}
        onSuccess={() => toast.success("Schritte gespeichert.")}
      />
    </div>
  );
}
