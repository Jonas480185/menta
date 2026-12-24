import type { Metadata } from "next";

import { LogMealSwitch } from "@/components/logging/log-meal-switch";
import { LogSearch } from "@/components/logging/log-search";
import { PasstNoch } from "@/components/logging/passt-noch";
import { PageHeader } from "@/components/ui/page-header";
import { hourInTimezone, isIsoDate, todayInTimezone } from "@/lib/dates";
import { formatRelativeDay } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { getQuickPicks } from "@/server/services/foods";
import { listMeals, suggestMealId } from "@/server/services/logging";
import { getSuggestions } from "@/server/services/suggestions";

export const metadata: Metadata = { title: "Loggen" };

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const sp = await searchParams;
  const ctx = await getServiceContext();
  const today = todayInTimezone(ctx.timezone);
  const date = typeof sp.date === "string" && isIsoDate(sp.date) ? sp.date : today;
  const meals = await listMeals(ctx);
  const hour = hourInTimezone(ctx.timezone);
  const mealId =
    (typeof sp.meal === "string" && meals.find((m) => m.id === sp.meal)?.id) ||
    suggestMealId(meals, hour) ||
    meals[0].id;
  const [quickPicks, suggestions] = await Promise.all([
    getQuickPicks(ctx, 10),
    // What "still fits" only means something for the day that is still running.
    date === today ? getSuggestions(ctx, { date, mealId }) : null,
  ]);
  const mealName = meals.find((m) => m.id === mealId)!.name;

  return (
    <main className="mx-auto w-full max-w-content px-gutter py-4 lg:max-w-wide lg:px-10 lg:py-8">
      <PageHeader
        title="Loggen"
        eyebrow={formatRelativeDay(date, today)}
        back={{ href: date === today ? "/today" : `/diary/${date}`, label: "Zurück" }}
        className="pt-0 pb-4"
      />
      <div className="flex flex-col gap-3">
        <LogMealSwitch
          meals={meals.map((m) => ({ id: m.id, name: m.name }))}
          value={mealId}
          date={date}
          className="lg:max-w-[calc(100%-25rem)]"
        />
        <LogSearch
          date={date}
          mealId={mealId}
          quickPicks={quickPicks}
          aside={
            suggestions && (suggestions.items.length > 0 || suggestions.empty) ? (
              <PasstNoch suggestions={suggestions} mealId={mealId} mealName={mealName} />
            ) : null
          }
        />
      </div>
    </main>
  );
}
