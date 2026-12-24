"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/result";
import { z } from "@/lib/zod";
import { getServiceContext } from "@/server/auth/context";
import { acceptSuggestedTarget } from "@/server/services/energy-balance";

const AcceptSchema = z.object({ targetKcal: z.number().int().positive() });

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
