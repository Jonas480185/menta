import { Plus } from "lucide-react";
import Link from "next/link";

import { ruledList, addButtonClass } from "@/components/ui/tokens";
import { roundToTotal } from "@/domain/day-band";
import { formatNumber } from "@/lib/format";
import type { DayMealGroup } from "@/server/services/nutrition";

/** The meals of the day, named as in the band above. */
export function MealList({ meals, date }: { meals: DayMealGroup[]; date: string }) {
  // Rounded as in the band, so both show the same number for a meal and the rows add up.
  const kcal = roundToTotal(meals.map((m) => m.totals.kcal));
  return (
    <ul className={ruledList}>
      {meals.map(({ meal, entries }, index) => {
        const filled = entries.length > 0;
        return (
          <li key={meal.id} className="flex items-center gap-3">
            <Link
              href={`/diary/${date}#meal-${meal.id}`}
              className="group flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-1 rounded-sm py-3 focus-ring"
            >
              <span className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 text-headline wrap-anywhere group-hover:underline">
                  {meal.name}
                </span>
                {filled && (
                  <span className="shrink-0 text-body-sm text-muted-foreground tabular">
                    <span className="text-headline text-foreground">{formatNumber(kcal[index])}</span> kcal
                  </span>
                )}
              </span>
              {filled && (
                <span className="line-clamp-2 text-body-sm wrap-anywhere text-muted-foreground">
                  {entries.map((e) => e.foodName).join(" · ")}
                </span>
              )}
            </Link>
            <Link
              href={`/log?date=${date}&meal=${meal.id}`}
              aria-label={`Zu ${meal.name} hinzufügen`}
              className={addButtonClass}
            >
              <Plus className="size-5" strokeWidth={2.25} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
