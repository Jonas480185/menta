"use server";

import { suggestionsInputSchema, type SuggestionsRequest } from "@/domain/suggestions";
import { runAction } from "@/lib/result";
import { getServiceContext } from "@/server/auth/context";
import { getSuggestions } from "@/server/services/suggestions";

export async function getSuggestionsAction(input: SuggestionsRequest) {
  return runAction(async () => {
    const data = suggestionsInputSchema.parse(input);
    return getSuggestions(await getServiceContext(), data);
  });
}
