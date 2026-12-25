"use client";

/**
 * Delete, move and copy of diary entries. Each reports what happened and offers to take it back,
 * so none of them needs a confirmation dialog.
 */
import { useTransition } from "react";

import { copyDiaryEntriesAction, removeDiaryEntriesAction } from "@/app/(app)/diary/actions";
import { deleteEntryAction, restoreEntryAction, updateEntryAction } from "@/app/(app)/log/actions";
import { toast, undoToast } from "@/components/ui/sonner";
import { formatRelativeDay, formatNumber } from "@/lib/format";
import { addDays, type IsoDate } from "@/lib/dates";
import type { ActionResult } from "@/lib/result";
import { NETWORK_ERROR } from "@/lib/use-action";

export interface Slot {
  date: IsoDate;
  mealId: string;
}

/** "heute", "gestern", "morgen" inside a sentence, otherwise "Mo., 16. März". */
export function dayInSentence(date: IsoDate, today: IsoDate): string {
  const label = formatRelativeDay(date, today);
  return date === today || date === addDays(today, -1) || date === addDays(today, 1)
    ? label.toLowerCase()
    : label;
}

/** Runs an action and turns failures (also a lost connection) into a toast. */
async function attempt<T>(action: () => Promise<ActionResult<T>>): Promise<{ data: T } | null> {
  const result = await action().catch(() => null);
  if (result?.ok) return { data: result.data };
  toast.error(result?.error.message ?? NETWORK_ERROR.message);
  return null;
}

export function useDiaryOperations() {
  const [isPending, startTransition] = useTransition();
  const run = (work: () => Promise<void>) => startTransition(work);

  return {
    isPending,

    remove: (id: string, name: string) =>
      run(async () => {
        const done = await attempt(() => deleteEntryAction(id));
        if (!done) return;
        undoToast(`${name} gelöscht`, {
          onUndo: () => run(async () => void (await attempt(() => restoreEntryAction(done.data)))),
        });
      }),

    move: (id: string, name: string, from: Slot, to: Slot, toLabel: string) =>
      run(async () => {
        if (!(await attempt(() => updateEntryAction(id, to)))) return;
        undoToast(`${name} verschoben: ${toLabel}`, {
          onUndo: () => run(async () => void (await attempt(() => updateEntryAction(id, from)))),
        });
      }),

    copy: (
      from: { date: IsoDate; mealId?: string; entryId?: string },
      to: { date: IsoDate; mealId?: string },
      message: (count: number) => string,
    ) =>
      run(async () => {
        const done = await attempt(() => copyDiaryEntriesAction({ from, to }));
        if (!done) return;
        const { ids } = done.data;
        if (!ids.length) {
          toast("Nichts zum Kopieren gefunden");
          return;
        }
        undoToast(message(ids.length), {
          onUndo: () => run(async () => void (await attempt(() => removeDiaryEntriesAction({ ids })))),
        });
      }),
  };
}

export const entryCount = (n: number) => `${formatNumber(n)} ${n === 1 ? "Eintrag" : "Einträge"}`;
