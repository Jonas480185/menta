import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActivityList, AddActivityCaloriesToggle, AddActivitySheet, StepsRow } from "@/components/activity";
import { Tagesband } from "@/components/day-band";
import { DayHeader, dayTitle } from "@/components/diary/day-header";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { WaterPanel } from "@/components/water";
import { computeDayBand, type DayBandGeometry } from "@/domain/day-band";
import { isIsoDate, todayInTimezone } from "@/lib/dates";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireOnboardedContext } from "@/server/auth/context";
import { getActivitySummary } from "@/server/services/activity";
import { getDaySummary } from "@/server/services/nutrition";
import { getWaterSummary } from "@/server/services/water";

export const metadata: Metadata = { title: "Aktivität" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const ctx = await requireOnboardedContext();
  const today = todayInTimezone(ctx.timezone);
  const { date: rawDate } = await searchParams;
  const date = rawDate && isIsoDate(rawDate) ? rawDate : today;
  const isToday = date === today;

  const [activity, water, day] = await Promise.all([
    getActivitySummary(ctx, date),
    getWaterSummary(ctx, date),
    getDaySummary(ctx, date),
  ]);
  const geometry = computeDayBand({
    // One block for everything eaten: here the question is what activity adds, not which meal.
    meals: [{ id: "eaten", label: "Gegessen", kcal: day.consumed.kcal }],
    targetKcal: day.targets?.calories ?? null,
    activityKcal: day.activityKcal,
  });
  const { title, subtitle } = dayTitle(date, today);

  return (
    <Page>
      <DayHeader
        title="Aktivität"
        subtitle={`${title}, ${subtitle.replace(/^[^,]+, /, "")}`}
        date={date}
        today={today}
        hrefFor={(d) => (d === today ? "/activity" : `/activity?date=${d}`)}
        allowFuture={false}
      />

      <section aria-label="Aktivität und Tagesbudget" className="mt-6 flex flex-col gap-5 lg:mt-12 lg:gap-7">
        {activity.entries.length === 0 ? (
          // A giant zero would say less than a sentence.
          <p className="text-heading">{isToday ? "Heute noch keine Aktivität" : "Keine Aktivität"}</p>
        ) : (
          <p data-slot="activity-total" className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="numeric text-hero lg:text-hero-lg">{formatNumber(activity.activeKcal)}</span>
            <span className="text-body font-medium text-muted-foreground">
              kcal durch Aktivität
              {activity.minutes > 0 ? ` in ${formatNumber(activity.minutes)}${NBSP}min` : ""}
            </span>
          </p>
        )}
        {day.targets && (
          <div>
            <p
              className={cn(
                "mb-2.5 text-body-sm",
                geometry.status === "over" ? "text-over-strong" : "text-muted-foreground",
              )}
            >
              {day.consumed.kcal > 0
                ? budgetSentence(geometry, isToday, activity.activeKcal)
                : // Missing food is missing data, not a day eaten under the target.
                  "Kein Essen eingetragen"}
            </p>
            <Tagesband
              geometry={geometry}
              size="md"
              eatenOnAxis={false}
              // Under "Keine Aktivität" a bare "nothing logged" would read as being about activity.
              emptyLabel="Noch nichts gegessen"
              hrefFor={() => `/diary/${date}`}
            />
          </div>
        )}
        <AddActivityCaloriesToggle
          enabled={activity.addActivityCalories}
          className="border-t border-border pt-3"
        />
        {!day.targets && (
          <p className="text-body-sm text-muted-foreground">
            Noch kein Kalorienziel.{" "}
            <Link className="rounded-xs text-primary-strong underline focus-ring" href="/settings/goals">
              Ziel festlegen
            </Link>
          </p>
        )}
      </section>

      <div className="mt-section grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-section">
          <Section
            title="Aktivitäten"
            action={
              <AddActivitySheet
                date={date}
                weightKg={activity.weightKg}
                weightIsFallback={activity.weightIsFallback}
                trigger={
                  <Button variant="soft" size="sm" className="-my-2">
                    <Plus aria-hidden="true" />
                    Hinzufügen
                  </Button>
                }
              />
            }
          >
            <ActivityList date={date} entries={activity.entries} isToday={isToday} />
          </Section>
          <Section title="Schritte">
            <StepsRow
              date={date}
              steps={activity.steps}
              stepGoal={activity.stepGoal}
              stepsKcalEstimate={activity.stepsKcalEstimate}
              weightIsFallback={activity.weightIsFallback}
            />
          </Section>
        </div>
        <Section id="wasser" title="Wasser" className="scroll-mt-4">
          <WaterPanel
            date={date}
            isToday={isToday}
            goalMl={water.goalMl}
            entries={water.entries}
            timezone={ctx.timezone}
          />
        </Section>
      </div>
    </Page>
  );
}

/** What the band below says in words, including whether activity is part of the budget. */
function budgetSentence(
  { status, freeKcal, overKcal, activityKcal }: DayBandGeometry,
  isToday: boolean,
  burned: number,
) {
  const state =
    status === "over"
      ? `${formatNumber(overKcal)} kcal über dem Ziel`
      : `${formatNumber(freeKcal)} kcal ${isToday ? "übrig" : "unter dem Ziel"}`;
  if (activityKcal > 0) return `${state}, inklusive ${formatNumber(activityKcal)} kcal aus Aktivität`;
  return burned > 0 ? `${state}. Die Aktivität ist nicht eingerechnet.` : state;
}
