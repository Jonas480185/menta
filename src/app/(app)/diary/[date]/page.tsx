import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { buildWeek, weekStart } from "@/components/dashboard/week";
import { WeekStrip } from "@/components/dashboard/week-strip";
import { BandBalance, MacroMeters } from "@/components/day-band";
import { CopyDayButton } from "@/components/diary/copy-day-button";
import { DayDetails } from "@/components/diary/day-details";
import { DayHeader, dayTitle } from "@/components/diary/day-header";
import { DiaryBand } from "@/components/diary/diary-band";
import { MealLedger } from "@/components/diary/meal-ledger";
import { Section } from "@/components/ui/section";
import { formatWaterAmount } from "@/components/water/format";
import { computeDayBand, type DayBandGeometry } from "@/domain/day-band";
import { detailNutrients } from "@/domain/diary";
import { addDays, isIsoDate, todayInTimezone } from "@/lib/dates";
import { formatKcal, NBSP } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { getActivitySummary } from "@/server/services/activity";
import { getCountedActivityByDate, getDailyTotals, getDaySummary } from "@/server/services/nutrition";
import { getWaterSummary } from "@/server/services/water";

export const metadata: Metadata = { title: "Tagebuch" };

export default async function DiaryPage({ params }: PageProps<"/diary/[date]">) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();
  const ctx = await getServiceContext();
  const today = todayInTimezone(ctx.timezone);
  const from = weekStart(date);
  const to = addDays(from, 6);
  const previous = addDays(date, -1);
  const [day, weekRows, weekActivity, previousRows, water, activity] = await Promise.all([
    getDaySummary(ctx, date),
    getDailyTotals(ctx, from, to),
    getCountedActivityByDate(ctx, from, to),
    getDailyTotals(ctx, previous, previous),
    getWaterSummary(ctx, date),
    getActivitySummary(ctx, date),
  ]);
  const targets = day.targets;
  const geometry = computeDayBand({
    meals: day.meals.map(({ meal, totals }) => ({ id: meal.id, label: meal.name, kcal: totals.kcal })),
    targetKcal: targets?.calories ?? null,
    activityKcal: day.activityKcal,
  });
  const week = buildWeek(
    date,
    weekRows.map((r) => ({ date: r.date, kcal: r.totals.kcal, target: r.targets?.calories ?? null })),
    targets?.calories ?? null,
    weekActivity,
  );
  const empty = day.entryCount === 0;

  return (
    <main className="mx-auto w-full max-w-content px-gutter pt-safe-offset-4 pb-6 lg:max-w-wide lg:px-10 lg:pt-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <DayHeader
          {...dayTitle(date, today)}
          date={date}
          today={today}
          hrefFor={(d) => `/diary/${d}`}
          className="lg:flex-1"
        />
        <WeekStrip className="lg:w-[22rem]" days={week} selected={date} today={today} linkFuture />
      </div>

      <section
        aria-label="Kalorien und Makros"
        className="mt-6 grid gap-5 lg:mt-12 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-end lg:gap-x-10 lg:gap-y-7"
      >
        <BandBalance geometry={geometry} override={balanceWording(geometry, date, today)} />
        <DiaryBand
          geometry={geometry}
          emptyLabel={date < today ? "Nichts eingetragen" : date > today ? "Noch nichts geplant" : undefined}
          className="lg:order-last lg:col-span-2"
        />
        {targets ? (
          <MacroMeters values={day.consumed} targets={targets} />
        ) : (
          <p className="text-body-sm text-muted-foreground">
            Noch kein Kalorienziel.{" "}
            <Link className="focus-ring rounded-xs text-primary-strong underline" href="/settings/goals">
              Ziel festlegen
            </Link>
          </p>
        )}
      </section>

      <div className="mt-section grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-12">
        <MealLedger
          meals={day.meals}
          date={date}
          today={today}
          action={empty && previousRows.length > 0 ? <CopyDayButton date={date} today={today} /> : undefined}
        />
        {/* Stays in view beside a long list of entries. */}
        <div className="flex min-w-0 flex-col gap-section lg:sticky lg:top-8">
          <Section title="Aktivität und Wasser">
            <ul className="divide-y divide-border border-y border-border">
              <LinkRow
                href={`/activity?date=${date}`}
                label="Aktivität"
                value={activity.entries.length ? formatKcal(Math.round(activity.activeKcal)) : "Keine"}
                detail={
                  day.activityKcal > 0
                    ? "zählt zum Budget"
                    : activity.minutes > 0
                      ? `${activity.minutes}${NBSP}min`
                      : undefined
                }
              />
              <LinkRow
                href={`/activity?date=${date}`}
                label="Wasser"
                value={formatWaterAmount(water.totalMl)}
                detail={water.goalMl > 0 ? `von ${formatWaterAmount(water.goalMl)}` : undefined}
              />
            </ul>
          </Section>
          {!empty && (
            <DayDetails
              nutrients={detailNutrients(day.meals.flatMap((m) => m.entries.map((e) => e.totals)))}
              entries={day.entryCount}
              fiberTargetG={targets?.fiberG}
            />
          )}
        </div>
      </div>
    </main>
  );
}

/** "kcal übrig" only fits today. A past day is closed, a future one is a plan. */
function balanceWording(geometry: DayBandGeometry, date: string, today: string) {
  const { status, budgetKcal, freeKcal } = geometry;
  if (date === today || !budgetKcal) return undefined;
  if (date > today) {
    return status === "empty"
      ? { value: budgetKcal, caption: "kcal Ziel" }
      : { value: freeKcal, caption: "kcal noch frei" };
  }
  return status === "empty"
    ? { value: 0, caption: "kcal eingetragen" }
    : { value: freeKcal, caption: "kcal unter dem Ziel" };
}

function LinkRow({ href, label, value, detail }: { href: string; label: string; value: string; detail?: string }) {
  return (
    <li>
      <Link href={href} className="focus-ring group flex min-h-16 items-center gap-3 rounded-sm py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-caption text-muted-foreground group-hover:underline">{label}</span>
          <span className="tabular flex flex-wrap items-baseline gap-x-2">
            <span className="text-headline">{value}</span>
            {detail && <span className="text-body-sm text-muted-foreground">{detail}</span>}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
