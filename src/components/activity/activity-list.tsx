"use client";

import { Trash2 } from "lucide-react";
import { useOptimistic, useTransition } from "react";

import { addActivityAction, deleteActivityAction } from "@/app/(app)/activity/actions";
import { IconButton } from "@/components/ui/icon-button";
import { toast, undoToast } from "@/components/ui/sonner";
import { ruledList } from "@/components/ui/tokens";
import type { IsoDate } from "@/lib/dates";
import { formatNumber, NBSP } from "@/lib/format";
import { NETWORK_ERROR } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import type { ActivityEntry } from "@/server/services/activity";

import { TYPE_LABEL } from "./add-activity-sheet";

export interface ActivityListProps {
  date: IsoDate;
  entries: ActivityEntry[];
  isToday: boolean;
}

type OptimisticAction = { type: "add"; entry: ActivityEntry } | { type: "remove"; id: string };

function reducer(list: ActivityEntry[], action: OptimisticAction): ActivityEntry[] {
  return action.type === "add" ? [...list, action.entry] : list.filter((e) => e.id !== action.id);
}

/** Type, duration and note in one quiet line. */
function details(entry: ActivityEntry): string {
  return [
    TYPE_LABEL[entry.type === "steps" ? "other" : entry.type],
    entry.durationMin != null ? `${formatNumber(entry.durationMin)}${NBSP}min` : null,
    entry.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Non-steps activities of the day, newest first, with delete and undo. */
export function ActivityList({ date, entries, isToday }: ActivityListProps) {
  const [optimisticEntries, applyOptimistic] = useOptimistic(entries, reducer);
  const [, startTransition] = useTransition();

  const restore = (entry: ActivityEntry) => {
    startTransition(async () => {
      applyOptimistic({ type: "add", entry });
      const result = await addActivityAction({
        date,
        metKey: entry.metKey,
        name: entry.metKey ? null : entry.name,
        durationMin: entry.durationMin,
        caloriesBurned: entry.caloriesBurned,
        note: entry.note,
      }).catch(() => null);
      if (!result?.ok) toast.error(result?.error.message ?? NETWORK_ERROR.message);
    });
  };

  const remove = (entry: ActivityEntry) => {
    startTransition(async () => {
      applyOptimistic({ type: "remove", id: entry.id });
      const result = await deleteActivityAction({ id: entry.id }).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.error.message ?? NETWORK_ERROR.message);
        return;
      }
      undoToast(`${entry.name} gelöscht`, { onUndo: () => restore(result.data) });
    });
  };

  if (optimisticEntries.length === 0) {
    return (
      <p className="border-y border-border py-5 text-body-sm text-muted-foreground">
        {isToday ? "Heute noch nichts eingetragen." : "An diesem Tag ist nichts eingetragen."}
      </p>
    );
  }

  return (
    <ul aria-label="Eingetragene Aktivitäten" className={ruledList}>
      {[...optimisticEntries].reverse().map((entry) => {
        const pending = entry.id.startsWith("pending-");
        return (
          <li
            key={entry.id}
            className={cn("flex min-h-16 items-center gap-3 py-2.5", pending && "opacity-60")}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-body wrap-anywhere">{entry.name}</span>
              <span className="block text-body-sm wrap-anywhere text-muted-foreground">{details(entry)}</span>
            </span>
            {entry.caloriesBurned != null && entry.caloriesBurned > 0 && (
              <span className="shrink-0 text-body-sm text-muted-foreground tabular">
                <span className="text-body font-semibold text-foreground">
                  {formatNumber(entry.caloriesBurned)}
                </span>{" "}
                kcal
              </span>
            )}
            <IconButton
              label={`${entry.name} löschen`}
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
  );
}
