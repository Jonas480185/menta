import { z } from "@/lib/zod";

export const suggestionsInputSchema = z.object({
  date: z.iso.date(),
  /** Foods usually eaten in this meal rank higher. */
  mealId: z.uuid().optional(),
});
export type SuggestionsRequest = z.infer<typeof suggestionsInputSchema>;
