import type { Metadata } from "next";

import { QuickEntry } from "@/components/logging/quick-entry";
import { PageHeader } from "@/components/ui/page-header";
import { hourInTimezone, isIsoDate, todayInTimezone } from "@/lib/dates";
import { formatRelativeDay } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { suggestMealId } from "@/server/services/logging";
import { getDaySummary } from "@/server/services/nutrition";
import { previewDay } from "@/server/services/nutrition/preview";

export const metadata: Metadata = { title: "Als Text loggen" };

export default async function LogTextPage({ searchParams }: PageProps<"/log/text">) {
  const sp = await searchParams;
  const ctx = await getServiceContext();
  const today = todayInTimezone(ctx.timezone);
  const date = typeof sp.date === "string" && isIsoDate(sp.date) ? sp.date : today;
  const day = await getDaySummary(ctx, date);
  const meals = day.meals
    .filter((m) => !m.meal.isArchived)
    .map((m) => ({ id: m.meal.id, name: m.meal.name }));
  const requested = meals.find((m) => m.id === sp.meal)?.id;
  const mealId = requested ?? suggestMealId(meals, hourInTimezone(ctx.timezone)) ?? meals[0].id;

  return (
    <main className="mx-auto w-full max-w-content px-gutter pt-4 lg:max-w-wide lg:px-10 lg:pt-8">
      <PageHeader
        title="Als Text loggen"
        eyebrow={formatRelativeDay(date, today)}
        back={{
          href: requested
            ? `/log?date=${date}&meal=${requested}`
            : date === today
              ? "/today"
              : `/diary/${date}`,
          label: "Zurück",
        }}
        className="pt-0 pb-4"
      />
      <QuickEntry
        date={date}
        initialMealId={mealId}
        meals={meals}
        day={previewDay(day, date === today)}
        returnTo={date === today ? "/today" : `/diary/${date}`}
      />
    </main>
  );
}
