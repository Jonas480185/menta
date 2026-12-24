"use client";

import { Plus } from "lucide-react";

import { AddButton, FoodRow } from "@/components/foods/food-row";
import { Section } from "@/components/ui/section";
import { Spinner } from "@/components/ui/spinner";
import { ruledList } from "@/components/ui/tokens";
import type { Suggestions, SuggestionsEmptyReason } from "@/domain/suggestions/types";

import { useAddPortion } from "./quick-add";

/**
 * Reasons that deserve a sentence. The others stay silent: without a target or a history there is
 * nothing to say yet, and a reached target is already visible on the band.
 */
const SPOKEN: ReadonlySet<SuggestionsEmptyReason> = new Set(["little_budget", "nothing_fits"]);

/** "Passt noch": up to three of the user's own foods that fit into what is left today. */
export function PasstNoch({
  suggestions,
  mealId,
  mealName,
  className,
}: {
  suggestions: Suggestions;
  mealId: string;
  mealName: string;
  className?: string;
}) {
  const { add, pendingId } = useAddPortion();
  const { date, items, empty } = suggestions;
  if (!items.length && !(empty && SPOKEN.has(empty.reason))) return null;

  return (
    <Section
      title="Passt noch"
      className={className}
      action={items.length > 0 && <span className="text-body-sm text-muted-foreground">für {mealName}</span>}
    >
      {items.length === 0 ? (
        <p className="border-t border-border pt-3 text-body-sm text-muted-foreground">{empty?.message}</p>
      ) : (
        <ul className={ruledList}>
          {items.slice(0, 3).map((item) => (
            <FoodRow
              key={item.foodId}
              href={`/log/food/${item.foodId}?date=${date}&meal=${mealId}`}
              name={item.name}
              // The reason already ends with the calories of this portion.
              meta={`${item.portionLabel} · ${item.reason}`}
              action={
                <AddButton
                  aria-label={`${item.name}, ${item.portionLabel}, zu ${mealName} hinzufügen`}
                  disabled={pendingId !== null}
                  onClick={() =>
                    void add(item.name, item.kcal, {
                      date,
                      mealId,
                      foodId: item.foodId,
                      servingId: item.servingId,
                      quantity: item.quantity,
                    })
                  }
                >
                  {pendingId === item.foodId ? (
                    <Spinner />
                  ) : (
                    <Plus aria-hidden className="size-5" strokeWidth={2.25} />
                  )}
                </AddButton>
              }
            />
          ))}
        </ul>
      )}
    </Section>
  );
}
