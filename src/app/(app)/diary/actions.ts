"use server";

import { revalidatePath } from "next/cache";
import { isIsoDate } from "@/lib/dates";
import { runAction, type ActionResult } from "@/lib/result";
import { z } from "@/lib/zod";
import { getServiceContext } from "@/server/auth/context";
import { copyEntriesReturningIds, deleteEntries } from "@/server/services/logging";

const date = z.string().refine(isIsoDate, "Ungültiges Datum");
const copySchema = z.object({
  from: z.object({ date, mealId: z.uuid().optional(), entryId: z.uuid().optional() }),
  to: z.object({ date, mealId: z.uuid().optional() }),
});
const removeSchema = z.object({ ids: z.array(z.uuid()).min(1).max(500) });

function refresh() {
  revalidatePath("/today");
  revalidatePath("/diary", "layout");
  revalidatePath("/log");
}

/** Copies one entry, one meal or a whole day. The new ids make the copy undoable. */
export async function copyDiaryEntriesAction(input: unknown): Promise<ActionResult<{ ids: string[] }>> {
  return runAction(async () => {
    const { from, to } = copySchema.parse(input);
    const ids = await copyEntriesReturningIds(await getServiceContext(), from, to);
    refresh();
    return { ids };
  });
}

export async function removeDiaryEntriesAction(input: unknown): Promise<ActionResult<{ removed: number }>> {
  return runAction(async () => {
    const { ids } = removeSchema.parse(input);
    const removed = await deleteEntries(await getServiceContext(), ids);
    refresh();
    return { removed };
  });
}
