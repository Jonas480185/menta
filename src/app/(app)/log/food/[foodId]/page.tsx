import type { Metadata } from "next";
import { displayBrand } from "@/domain/food/listing";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";

import { LogFoodForm } from "@/components/logging/log-food-form";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { hourInTimezone, isIsoDate, todayInTimezone } from "@/lib/dates";
import { isAppError } from "@/lib/errors";
import { getServiceContext } from "@/server/auth/context";
import { mealEntries } from "@/server/db/schema";
import { getFoodForUser, quickPortion } from "@/server/services/foods";
import { listMeals, suggestMealId } from "@/server/services/logging";
import { getDaySummary } from "@/server/services/nutrition";
import { previewDay } from "@/server/services/nutrition/preview";

export const metadata: Metadata = { title: "Lebensmittel" };

export default async function LogFoodPage({ params, searchParams }: PageProps<"/log/food/[foodId]">) {
  const [{ foodId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await getServiceContext();
  const food = await getFoodForUser(ctx, foodId).catch((e) => {
    if (isAppError(e)) notFound();
    throw e;
  });
  const today = todayInTimezone(ctx.timezone);
  const meals = await listMeals(ctx);

  // A mangled link opens the food for a new entry instead of an error page.
  const entryParam = z.uuid().safeParse(sp.entry).data;
  const [entry] = entryParam
    ? await ctx.db
        .select()
        .from(mealEntries)
        .where(and(eq(mealEntries.id, entryParam), eq(mealEntries.userId, ctx.userId)))
    : [];
  const date = entry?.date ?? (typeof sp.date === "string" && isIsoDate(sp.date) ? sp.date : today);
  const hour = hourInTimezone(ctx.timezone);
  const mealId =
    entry?.mealId ??
    ((typeof sp.meal === "string" && meals.find((m) => m.id === sp.meal)?.id) ||
      food.lastUsage?.mealId ||
      suggestMealId(meals, hour) ||
      meals[0].id);

  // The same portion the one tap add uses, including a last amount entered in plain grams.
  const portion = entry ?? quickPortion(food);
  const day = await getDaySummary(ctx, date);

  return (
    <Page className="pt-4 pb-0 lg:pt-8 lg:pb-8">
      <PageHeader
        title=""
        back={{ href: entry ? `/diary/${date}` : `/log?date=${date}&meal=${mealId}`, label: "Zurück" }}
        className="pt-0 pb-2 [&_h1]:hidden"
      />
      <LogFoodForm
        food={{
          id: food.id,
          name: food.name,
          brandName: displayBrand(food.brandName),
          basis: food.nutrientBasis,
          per100: {
            kcal: food.nutrients.kcal,
            proteinG: food.nutrients.proteinG,
            carbsG: food.nutrients.carbsG,
            fatG: food.nutrients.fatG,
            fiberG: food.nutrients.fiberG ?? null,
            sugarG: food.nutrients.sugarG ?? null,
          },
          servings: food.servings.map((s) => ({
            id: s.id,
            label: s.label,
            grams: s.grams,
            isDefault: s.isDefault,
          })),
          isFavorite: food.isFavorite,
          source: food.source,
        }}
        meals={meals.map((m) => ({ id: m.id, name: m.name }))}
        date={date}
        initial={{ mealId, servingId: portion.servingId, quantity: portion.quantity }}
        entryId={entry?.id}
        targets={
          day.targets
            ? {
                calories: day.targets.calories,
                proteinG: day.targets.proteinG,
                carbsG: day.targets.carbsG,
                fatG: day.targets.fatG,
              }
            : null
        }
        day={previewDay(day, date === today, entry?.id)}
        returnTo={date === today ? "/today" : `/diary/${date}`}
      />
    </Page>
  );
}
