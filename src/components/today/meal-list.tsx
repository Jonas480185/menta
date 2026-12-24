import { Plus } from "lucide-react";
import Link from "next/link";

import { formatNumber } from "@/lib/format";
import type { DayMealGroup } from "@/server/services/nutrition";

/** The meals of the day, named as in the band above. */
export function MealList({ meals, date }: { meals: DayMealGroup[]; date: string }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {meals.map(({ meal, totals, entries }) => {
        const filled = entries.length > 0;
        return (
          <li key={meal.id} className="flex items-center gap-3">
            <Link
              href={`/diary/${date}#meal-${meal.id}`}
              className="focus-ring group flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-1 rounded-sm py-3"
            >
              <span className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 text-headline wrap-anywhere group-hover:underline">{meal.name}</span>
                {filled && (
                  <span className="tabular shrink-0 text-body-sm text-muted-foreground">
                    <span className="text-headline text-foreground">{formatNumber(totals.kcal)}</span> kcal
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
              className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-control text-primary-strong transition-[background-color,scale] duration-150 hover:bg-accent active:scale-95"
            >
              <Plus className="size-5" strokeWidth={2.25} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
