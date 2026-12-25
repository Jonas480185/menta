"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { addWaterAction, deleteWaterAction, setWaterGoalAction } from "@/app/(app)/activity/actions";
import { ValueSheet } from "@/components/activity/value-sheet";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { toast, undoToast } from "@/components/ui/sonner";
import { ruledList } from "@/components/ui/tokens";
import { ACTIVITY_LIMITS } from "@/domain/activity";
import type { IsoDate } from "@/lib/dates";
import { formatMl } from "@/lib/format";
import { NETWORK_ERROR } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import type { WaterEntry } from "@/server/services/water";

import { AddWaterButton } from "./add-water-button";
import { formatWaterAmount, formatWaterProgress } from "./format";

export const WATER_QUICK_AMOUNTS = [250, 330, 500] as const;

export interface WaterPanelProps {
  date: IsoDate;
  isToday: boolean;
  goalMl: number;
  entries: WaterEntry[];
  /** IANA timezone for entry times. */
  timezone: string;
}

type OptimisticAction = { type: "add"; entry: WaterEntry } | { type: "remove"; id: string };

function reducer(list: WaterEntry[], action: OptimisticAction): WaterEntry[] {
  return action.type === "add" ? [...list, action.entry] : list.filter((e) => e.id !== action.id);
}

/** Full water section of /activity: progress, quick-add, custom amount, goal, entry list with undo. */
export function WaterPanel({ date, isToday, goalMl, entries, timezone }: WaterPanelProps) {
  const [optimisticEntries, applyOptimistic] = useOptimistic(entries, reducer);
  const [, startTransition] = useTransition();
  const [customOpen, setCustomOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);

  const total = optimisticEntries.reduce((sum, e) => sum + e.amountMl, 0);
  const reached = goalMl > 0 && total >= goalMl;
  const remaining = Math.max(0, goalMl - total);
  const timeFormat = new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  });

  const optimisticAdd = (amountMl: number) =>
    applyOptimistic({
      type: "add",
      entry: {
        id: `pending-${Date.now()}-${Math.random()}`,
        date,
        amountMl,
        loggedAt: new Date().toISOString(),
      },
    });

  const restore = (entry: WaterEntry) => {
    startTransition(async () => {
      applyOptimistic({ type: "add", entry });
      const result = await addWaterAction({
        date: entry.date,
        amountMl: entry.amountMl,
        loggedAt: entry.loggedAt,
      }).catch(() => null);
      if (!result?.ok) toast.error(result?.error.message ?? NETWORK_ERROR.message);
    });
  };

  const remove = (entry: WaterEntry) => {
    startTransition(async () => {
      applyOptimistic({ type: "remove", id: entry.id });
      const result = await deleteWaterAction({ id: entry.id }).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.error.message ?? NETWORK_ERROR.message);
        return;
      }
      undoToast(`${formatMl(entry.amountMl)} Wasser gelöscht`, { onUndo: () => restore(result.data) });
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex flex-wrap items-baseline gap-x-2 tabular" aria-live="polite">
          <span className="text-stat">{formatWaterAmount(total)}</span>
          <span className="text-body-sm text-muted-foreground">
            {goalMl > 0 ? `von ${formatWaterAmount(goalMl)}` : "Kein Tagesziel gesetzt"}
          </span>
        </p>
        {goalMl > 0 && (
          <>
            <div
              role="progressbar"
              aria-label="Wasser"
              aria-valuemin={0}
              aria-valuemax={goalMl}
              aria-valuenow={Math.min(total, goalMl)}
              aria-valuetext={formatWaterProgress(total, goalMl)}
              className="mt-2.5 h-3 overflow-hidden rounded-full bg-band-free"
            >
              <div
                className="h-full rounded-full bg-water transition-[width] duration-300 ease-emphasized"
                style={{ width: `${Math.min(1, total / goalMl) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-caption text-muted-foreground tabular">
              {reached ? "Wasserziel erreicht." : `Noch ${formatWaterAmount(remaining)}`}
            </p>
          </>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Wasser schnell hinzufügen">
        {WATER_QUICK_AMOUNTS.map((ml) => (
          <AddWaterButton
            key={ml}
            date={date}
            amountMl={ml}
            onOptimisticAdd={optimisticAdd}
            variant="secondary"
            size="md"
            className="px-2 text-body-sm text-primary-strong"
            block
          />
        ))}
      </div>
      <div className="-mx-3 -mt-2 flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setCustomOpen(true)}>
          <Plus aria-hidden="true" />
          Andere Menge
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setGoalOpen(true)}>
          <Pencil aria-hidden="true" />
          Ziel ändern
        </Button>
      </div>

      {optimisticEntries.length === 0 ? (
        <p className="border-y border-border py-5 text-body-sm text-muted-foreground">
          {isToday ? "Heute noch kein Wasser eingetragen." : "An diesem Tag ist kein Wasser eingetragen."}
        </p>
      ) : (
        <ul aria-label="Wassereinträge" className={ruledList}>
          {[...optimisticEntries].reverse().map((entry) => {
            const pending = entry.id.startsWith("pending-");
            return (
              <li key={entry.id} className={cn("flex min-h-12 items-center gap-3", pending && "opacity-60")}>
                <span className="min-w-0 flex-1 text-body tabular">{formatMl(entry.amountMl)}</span>
                <span className="text-body-sm text-muted-foreground tabular">
                  {timeFormat.format(new Date(entry.loggedAt))} Uhr
                </span>
                <IconButton
                  label={`${formatMl(entry.amountMl)} Wasser löschen`}
                  className="rounded-control text-muted-foreground"
                  disabled={pending}
                  onClick={() => remove(entry)}
                >
                  <Trash2 />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}

      <ValueSheet
        open={customOpen}
        onOpenChange={setCustomOpen}
        title="Wasser hinzufügen"
        label="Menge"
        unit="ml"
        initialValue={null}
        min={ACTIVITY_LIMITS.waterMl.min}
        max={ACTIVITY_LIMITS.waterMl.max}
        step={50}
        submitLabel="Hinzufügen"
        onSubmit={(amountMl) => addWaterAction({ date, amountMl })}
        onSuccess={(ml) => toast.success(`${formatMl(ml)} Wasser hinzugefügt.`)}
      />
      <ValueSheet
        open={goalOpen}
        onOpenChange={setGoalOpen}
        title="Wasserziel"
        description="Richtwert für Erwachsene: etwa 1,5 bis 2,5 l am Tag, bei Hitze und Sport mehr."
        label="Tagesziel"
        unit="ml"
        initialValue={goalMl}
        min={ACTIVITY_LIMITS.waterGoalMl.min}
        max={ACTIVITY_LIMITS.waterGoalMl.max}
        step={250}
        submitLabel="Ziel speichern"
        onSubmit={(value) => setWaterGoalAction({ goalMl: value })}
        onSuccess={() => toast.success("Wasserziel gespeichert.")}
      />
    </div>
  );
}
