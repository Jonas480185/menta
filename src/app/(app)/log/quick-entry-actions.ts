"use server";

import { revalidatePath } from "next/cache";
import type { ParsedItem } from "@/domain/quick-entry/parse";
import { runAction } from "@/lib/result";
import { getServiceContext } from "@/server/auth/context";
import { evaluateAchievementsSafe } from "@/server/services/engagement";
import {
  chooseForFood,
  logQuickEntry,
  resolveQuickEntry,
  undoQuickEntry,
  type QuickLogInput,
} from "@/server/services/quick-entry";

function refresh() {
  revalidatePath("/today");
  revalidatePath("/diary", "layout");
  revalidatePath("/log");
}

export async function resolveQuickEntryAction(text: string) {
  return runAction(async () => resolveQuickEntry(await getServiceContext(), text));
}

export async function chooseQuickEntryFoodAction(foodId: string, item: ParsedItem) {
  return runAction(async () => chooseForFood(await getServiceContext(), foodId, item));
}

export async function logQuickEntryAction(input: QuickLogInput) {
  return runAction(async () => {
    const ctx = await getServiceContext();
    const result = await logQuickEntry(ctx, input);
    await evaluateAchievementsSafe(ctx);
    refresh();
    return result;
  });
}

export async function undoQuickEntryAction(entryIds: string[]) {
  return runAction(async () => {
    const result = await undoQuickEntry(await getServiceContext(), entryIds);
    refresh();
    return result;
  });
}
