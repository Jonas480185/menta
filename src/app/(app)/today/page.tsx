import type { Metadata } from "next";
import Link from "next/link";
import { Flame, ScanBarcode } from "lucide-react";
import { PasstNoch } from "@/components/logging/passt-noch";
import { QuickEntryField } from "@/components/logging/quick-entry-field";
import { MascotCoach } from "@/components/mascot/coach";
import { CopyYesterdayButton } from "@/components/dashboard/copy-yesterday-button";
import { buildWeek, weekStart } from "@/components/dashboard/week";
import { WeekStrip } from "@/components/dashboard/week-strip";
import { BandBalance, MacroMeters, Tagesband } from "@/components/day-band";
import { Page } from "@/components/shell/page";
import { BodyList } from "@/components/today/body-list";
import { MealList } from "@/components/today/meal-list";
import { Section } from "@/components/ui/section";
import { textLink } from "@/components/ui/tokens";
import { computeDayBand } from "@/domain/day-band";
import { addDays, hourInTimezone, todayInTimezone } from "@/lib/dates";
import { formatDateLong } from "@/lib/format";
import { getCurrentUser, getServiceContext } from "@/server/auth/context";
import { getActivitySummary } from "@/server/services/activity";
import { getMascotMessage, getStreak } from "@/server/services/engagement";
import { getCountedActivityByDate, getDailyTotals, getDaySummary } from "@/server/services/nutrition";
import { getCurrentWeight } from "@/server/services/profile";
import { suggestMealId } from "@/server/services/logging";
import { getSuggestions } from "@/server/services/suggestions";
import { getWaterSummary } from "@/server/services/water";
import { getWeightTrend } from "@/server/services/weight";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Heute" };

export default async function TodayPage() {
  const ctx = await getServiceContext();
  const today = todayInTimezone(ctx.timezone);
  const hour = hourInTimezone(ctx.timezone);
  // Milo and "Passt noch" read the same data as the page, so each of these is queried only once.
  const dayQuery = getDaySummary(ctx, today);
  const streakQuery = getStreak(ctx);
  const trendQuery = getWeightTrend(ctx, { from: addDays(today, -30), to: today });
  const suggestionQuery = dayQuery.then(async (summary) => {
    const meals = summary.meals.filter((m) => !m.meal.isArchived).map((m) => m.meal);
    const mealId = suggestMealId(meals, hour) ?? meals[0]?.id;
    const meal = meals.find((m) => m.id === mealId);
    if (!meal) return null;
    return { meal, suggestions: await getSuggestions(ctx, { date: today, mealId: meal.id }, dayQuery) };
  });
  const [day, yesterday, message, streak, water, activity, trend, weight, weekRows, weekActivity, user, fits] =
    await Promise.all([
      dayQuery,
      getDaySummary(ctx, addDays(today, -1)),
      getMascotMessage(ctx, { day: dayQuery, streak: streakQuery, trend: trendQuery }),
      streakQuery,
      getWaterSummary(ctx, today),
      getActivitySummary(ctx, today),
      trendQuery,
      getCurrentWeight(ctx),
      getDailyTotals(ctx, weekStart(today), today),
      getCountedActivityByDate(ctx, weekStart(today), today),
      getCurrentUser(),
      suggestionQuery,
    ]);
  const targets = day.targets;
  const geometry = computeDayBand({
    meals: day.meals.map(({ meal, totals }) => ({ id: meal.id, label: meal.name, kcal: totals.kcal })),
    targetKcal: targets?.calories ?? null,
    activityKcal: day.activityKcal,
  });
  const week = buildWeek(
    today,
    weekRows.map((r) => ({ date: r.date, kcal: r.totals.kcal, target: r.targets?.calories ?? null })),
    targets?.calories ?? null,
    weekActivity,
  );

  const greeting = hour < 5 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 18 ? "Hallo" : "Guten Abend";
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const weightEntries = Object.fromEntries(
    trend.points.flatMap((p) => (p.weightKg === null ? [] : [[p.date, p.weightKg]])),
  );

  // The first-run greeting explains the screen and stays on top; routine notes wait below the meals.
  const firstRun = message.key === "welcome";
  // On desktop he follows the body list, so both column headings keep the same baseline.
  const milo = <MascotCoach message={message} className="lg:col-start-2 lg:row-start-2 lg:mt-8" />;
  const streakLink = (className: string) =>
    streak.current > 0 && (
      <Link
        href="/achievements"
        aria-label={`${streak.current} ${streak.current === 1 ? "Tag" : "Tage"} in Folge geloggt`}
        className={cn(
          "h-11 items-center gap-1.5 rounded-control px-2.5 text-body-sm font-semibold text-muted-foreground focus-ring hover:bg-accent hover:text-foreground",
          className,
        )}
      >
        <Flame aria-hidden className="size-4" />
        <span className="text-foreground tabular">{streak.current}</span>
        <span className="hidden font-medium lg:inline">{streak.current === 1 ? "Tag" : "Tage"} in Folge</span>
      </Link>
    );

  return (
    <Page>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <header className="flex min-w-0 items-center justify-between gap-3 lg:flex-1">
          <div className="min-w-0">
            <h1 className="text-title break-words lg:text-[2.25rem]">
              <span className="lg:hidden">Heute</span>
              <span className="hidden lg:inline">
                {greeting}
                {firstName ? `, ${firstName}` : ""}
              </span>
            </h1>
            {/* The streak is part of the date line on desktop. */}
            <div className="flex flex-wrap items-center gap-x-2 text-body-sm text-muted-foreground">
              <p>{formatDateLong(today, { weekday: true })}</p>
              {streakLink("hidden -mx-2 -my-3 px-2 lg:inline-flex")}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {streakLink("flex lg:hidden")}
            <Link
              href="/scan"
              aria-label="Barcode scannen"
              className="flex size-11 items-center justify-center rounded-control bg-secondary text-foreground focus-ring hover:bg-accent lg:hidden"
            >
              <ScanBarcode aria-hidden className="size-5" />
            </Link>
          </div>
        </header>
        <WeekStrip
          className="lg:w-[22rem]"
          days={week}
          selected={today}
          today={today}
          todayHref={`/diary/${today}`}
        />
      </div>

      <section
        aria-label="Kalorien und Makros"
        className="mt-6 grid gap-5 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-end lg:gap-x-10 lg:gap-y-7"
      >
        <BandBalance geometry={geometry} />
        <Tagesband
          geometry={geometry}
          hrefFor={(mealId) => `/diary/${today}#meal-${mealId}`}
          className="lg:order-last lg:col-span-2"
        />
        {targets ? (
          <MacroMeters values={day.consumed} targets={targets} />
        ) : (
          <p className="text-body-sm text-muted-foreground">
            Noch kein Kalorienziel.{" "}
            <Link className="rounded-xs text-primary-strong underline focus-ring" href="/settings/goals">
              Ziel festlegen
            </Link>
          </p>
        )}
      </section>

      <div className="mt-section grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12 lg:gap-y-0">
        {firstRun && milo}
        <div className="flex min-w-0 flex-col gap-section lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <QuickEntryField date={today} />
          <Section
            title="Mahlzeiten"
            action={
              day.entryCount === 0 && yesterday.entryCount > 0 ? (
                <CopyYesterdayButton from={addDays(today, -1)} to={today} />
              ) : (
                <Link
                  href={`/diary/${today}`}
                  className={cn(textLink, "-my-3")}
                >
                  Tagebuch öffnen
                </Link>
              )
            }
          >
            <MealList meals={day.meals} date={today} />
          </Section>
        </div>

        {!firstRun && milo}
        <div className="flex min-w-0 flex-col gap-section lg:col-start-2 lg:row-start-1">
          {fits && (
            <PasstNoch suggestions={fits.suggestions} mealId={fits.meal.id} mealName={fits.meal.name} />
          )}
          <Section title="Wasser, Aktivität, Gewicht">
            <BodyList
              today={today}
              water={{ totalMl: water.totalMl, goalMl: water.goalMl }}
              activity={{
                activeKcal: activity.activeKcal,
                minutes: activity.minutes,
                count: activity.entries.length,
                weightKg: weight?.weightKg ?? 70,
                weightIsFallback: !weight,
              }}
              weight={{
                current: trend.current,
                trendCurrent: trend.trendCurrent,
                change7d: trend.change7d,
                entries: weightEntries,
              }}
            />
          </Section>
          <Link href="/progress/week" className={cn(textLink, "-mt-6")}>
            Wochenrückblick
          </Link>
        </div>
      </div>
    </Page>
  );
}
