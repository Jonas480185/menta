import { z } from "@/lib/zod";

export const weeklyReviewInputSchema = z.object({
  /** Any day of the wanted week; it is moved to that week's Monday. */
  weekStart: z.iso.date(),
});
export type WeeklyReviewRequest = z.infer<typeof weeklyReviewInputSchema>;
