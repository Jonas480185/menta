"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/result";
import { z } from "@/lib/zod";
import { getServiceContext } from "@/server/auth/context";
import { acceptSuggestedTarget, restoreTarget } from "@/server/services/energy-balance";

const kcal = z.number().int().positive();
const AcceptSchema = z.object({ targetKcal: kcal });
const UndoSchema = z.object({
  targetKcal: kcal,
  previous: z.object({ targetKcal: kcal, source: z.enum(["calculated", "manual"]) }),
});

/** Accepts the suggested calorie target the user was shown. */
export async function acceptSuggestedTargetAction(input: { targetKcal: number }) {
  return runAction(async () => {
    const data = AcceptSchema.parse(input);
    const ctx = await getServiceContext();
    const result = await acceptSuggestedTarget(ctx, data);
    revalidatePath("/", "layout");
    return result;
  });
}

/** Puts back the target that was in place before the suggestion was accepted. */
export async function undoSuggestedTargetAction(input: z.input<typeof UndoSchema>) {
  return runAction(async () => {
    const data = UndoSchema.parse(input);
    const ctx = await getServiceContext();
    await restoreTarget(ctx, data);
    revalidatePath("/", "layout");
    return data.previous;
  });
}
