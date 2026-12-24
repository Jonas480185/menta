"use client";

import { useState } from "react";

import { undoToast, toast } from "@/components/ui/sonner";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { addEntryAction, deleteEntryAction, quickAddAction } from "@/app/(app)/log/actions";

/** Confirms a one tap log and offers to take it back. */
export function toastLogged(name: string, kcal: number, entryId: string) {
  undoToast(`${name} geloggt · ${formatNumber(kcal)} kcal`, {
    onUndo: () =>
      void deleteEntryAction(entryId).then((result) => {
        if (result.ok) toast.success("Rückgängig gemacht.");
        else toast.error(result.error.message);
      }),
  });
}

/** Re-logs a food with its last portion. `pendingId` keeps the spinner on the tapped row only. */
export function useQuickAdd(date: string, mealId: string) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const action = useAction(quickAddAction, {
    onSuccess: (entry) => toastLogged(entry.name, entry.kcal, entry.id),
  });
  return {
    pendingId: action.isPending ? pendingId : null,
    add: (foodId: string) => {
      setPendingId(foodId);
      void action.execute({ foodId, date, mealId });
    },
  };
}

/** Logs a suggested portion as it is shown. */
export function useAddPortion() {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const action = useAction(addEntryAction);
  return {
    pendingId: action.isPending ? pendingId : null,
    add: async (
      name: string,
      kcal: number,
      input: { date: string; mealId: string; foodId: string; servingId: string | null; quantity: number },
    ) => {
      setPendingId(input.foodId);
      const result = await action.execute(input);
      if (result.ok) toastLogged(name, kcal, result.data.id);
    },
  };
}
