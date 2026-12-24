"use server";

import { weeklyReviewInputSchema, type WeeklyReviewRequest } from "@/domain/weekly-review";
import { runAction } from "@/lib/result";
import { getServiceContext } from "@/server/auth/context";
import { getWeeklyReview } from "@/server/services/weekly-review";

export async function getWeeklyReviewAction(input: WeeklyReviewRequest) {
  return runAction(async () => {
    const data = weeklyReviewInputSchema.parse(input);
    return getWeeklyReview(await getServiceContext(), data);
  });
}
