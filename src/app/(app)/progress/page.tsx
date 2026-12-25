import type { Metadata } from "next";
import Link from "next/link";
import { ExpenditureRange, roundKcal } from "@/components/analytics/expenditure-range";
import { IntakeChart } from "@/components/analytics/intake-chart";
import { RangeSwitch, type RangeKey } from "@/components/analytics/range-switch";
import { BandTrack, MacroMeters, Tagesband } from "@/components/day-band";
import { Page } from "@/components/shell/page";
import { ListGroup, ListItem } from "@/components/ui/list";
import { Section } from "@/components/ui/section";
import { textLink } from "@/components/ui/tokens";
import { cn } from "@/lib/utils";
import { projectionText } from "@/components/weight/copy";
import { WeightTrendChart } from "@/components/weight/weight-trend-chart";
import { computeDayBand } from "@/domain/day-band";
import { requirementChecklist } from "@/domain/energy-balance";
import { bucketIntake, summarizeIntake, type BucketSize, type IntakeSummary } from "@/domain/progress";
import { weekStartOf } from "@/domain/weekly-review";
import { addDays, todayInTimezone, type IsoDate } from "@/lib/dates";
import { formatDateShort, formatNumber, formatWeekdayShort, formatWeightKg } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { getEnergyBalance, type EnergyBalanceReport } from "@/server/services/energy-balance";
import { getStreak } from "@/server/services/engagement";
import { getIntakeHistory, type IntakeHistory } from "@/server/services/progress";
import { getWeeklyReview } from "@/server/services/weekly-review";
import { getWeightTrend, type WeightTrend } from "@/server/services/weight";

export const metadata: Metadata = { title: "Fortschritt" };

const RANGES: Record<RangeKey, { days: number; bucket: BucketSize }> = {
  "7d": { days: 7, bucket: "day" },
  "30d": { days: 30, bucket: "day" },
  "3m": { days: 91, bucket: "week" },
  "6m": { days: 182, bucket: "week" },
  "1y": { days: 365, bucket: "month" },
};

export default async function ProgressPage({ searchParams }: PageProps<"/progress">) {
  const sp = await searchParams;
  const range: RangeKey = typeof sp.range === "string" && sp.range in RANGES ? (sp.range as RangeKey) : "30d";
  const ctx = await getServiceContext();
  const today = todayInTimezone(ctx.timezone);
  // Finished days only: a running day would drag every average down.
  const to = addDays(today, -1);
  const from = addDays(today, -RANGES[range].days);
  const [history, trend, energy, week, streak] = await Promise.all([
    getIntakeHistory(ctx, from, to),
    getWeightTrend(ctx, { from, to: today }),
    getEnergyBalance(ctx, { today }),
    getWeeklyReview(ctx, { weekStart: today }),
    getStreak(ctx),
  ]);
  const summary = summarizeIntake(history.days);
  const buckets = bucketIntake(history.days, from, to, RANGES[range].bucket);
  const rangeDays = RANGES[range].days;

  return (
    <Page>
      {/* The range applies to both columns, so it closes a header that runs across both. */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:border-b lg:border-border lg:pb-4">
        <h1 className="text-title lg:text-[2.25rem]">Fortschritt</h1>
        <div className="lg:w-[22rem]">
          <RangeSwitch value={range} />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Eating summary={summary} meals={history.meals} rangeDays={rangeDays} />
        </div>

        <div className="flex min-w-0 flex-col gap-section lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Weight trend={trend} from={from} />
          <Expenditure report={energy} />
          <Week review={week} today={today} />
        </div>

        <div className="flex min-w-0 flex-col gap-section lg:col-start-1 lg:row-start-2">
          {history.days.length > 0 && (
            <Section
              title="Verlauf"
              description={
                RANGES[range].bucket === "day"
                  ? "Jeder Balken ist ein Tag."
                  : `Jeder Balken ist der Tagesschnitt ${RANGES[range].bucket === "week" ? "einer Woche" : "eines Monats"}.`
              }
            >
              <IntakeChart key={range} buckets={buckets} size={RANGES[range].bucket} />
            </Section>
          )}
          <ListGroup variant="plain" aria-label="Ziele und Serie">
            {summary.target && (
              <>
                <ListItem
                  title="Nah am Kalorienziel"
                  description="Höchstens 10 % darüber oder darunter"
                  trailing={<Count of={summary.nearDays} total={summary.targetDays} />}
                />
                <ListItem
                  title="Protein-Ziel erreicht"
                  trailing={<Count of={summary.proteinHitDays} total={summary.targetDays} />}
                />
              </>
            )}
            <ListItem title="Tage mit Einträgen" trailing={<Count of={summary.days} total={rangeDays} />} />
            <ListItem
              href="/achievements"
              title="Aktuelle Serie"
              trailing={
                <span className="text-body font-semibold text-foreground">
                  {formatNumber(streak.current)} {streak.current === 1 ? "Tag" : "Tage"}
                </span>
              }
            />
          </ListGroup>
        </div>
      </div>
    </Page>
  );
}

function Count({ of, total }: { of: number; total: number }) {
  return (
    <span className="text-body-sm text-muted-foreground">
      <span className="text-body font-semibold text-foreground">{formatNumber(of)}</span> von{" "}
      {formatNumber(total)}
    </span>
  );
}

function Eating({
  summary,
  meals,
  rangeDays,
}: {
  summary: IntakeSummary;
  meals: IntakeHistory["meals"];
  rangeDays: number;
}) {
  const geometry = computeDayBand({
    // Unrounded, so that the band adds up to the same average as the number above it.
    meals: meals.map((m) => ({ id: m.id, label: m.name, kcal: m.kcal })),
    targetKcal: summary.target ? Math.round(summary.target.kcal) : null,
  });
  const average = Math.round(summary.kcal);
  const difference = summary.target ? average - Math.round(summary.target.kcal) : null;
  const comparison =
    difference === null
      ? "Noch kein Kalorienziel festgelegt."
      : Math.abs(difference) < 10
        ? `Genau beim Ziel von ${formatNumber(summary.target!.kcal)} kcal.`
        : `${formatNumber(Math.abs(difference))} kcal ${difference > 0 ? "über" : "unter"} dem Ziel von ${formatNumber(summary.target!.kcal)}.`;

  return (
    <Section
      title="Was du isst"
      description={
        summary.days > 0
          ? `Schnitt aus ${formatNumber(summary.days)} ${summary.days === 1 ? "Tag" : "Tagen"} mit Einträgen, ohne heute.`
          : `In den letzten ${formatNumber(rangeDays)} Tagen vor heute ist nichts eingetragen.`
      }
    >
      <div className="flex flex-col gap-4">
        {summary.days > 0 && (
          <div>
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="numeric text-hero text-foreground lg:text-hero-lg">
                {formatNumber(average)}
              </span>
              <span className="text-body font-medium text-muted-foreground">kcal am Tag</span>
            </p>
            <p className="mt-1 text-body text-muted-foreground">{comparison}</p>
          </div>
        )}
        <Tagesband
          geometry={geometry}
          eatenLabel="im Schnitt"
          summary={
            summary.days > 0
              ? `Durchschnittstag: ${formatNumber(average)} kcal. ${comparison} ${geometry.segments.map((s) => `${s.label} ${formatNumber(s.kcal)} kcal`).join(", ")}.`
              : "Noch kein Durchschnittstag."
          }
        />
        {summary.days > 0 && summary.target ? (
          <MacroMeters values={summary} targets={summary.target} />
        ) : summary.days === 0 ? (
          <Link href="/log" className={textLink}>
            Essen loggen
          </Link>
        ) : null}
      </div>
    </Section>
  );
}

function Weight({ trend, from }: { trend: WeightTrend; from: IsoDate }) {
  const inRange = trend.points.filter((p) => p.trend !== null && p.date >= from);
  const first = inRange[0];
  const last = inRange.at(-1);
  const hasTrend = trend.entryCount >= 3 && trend.trendCurrent !== null;
  const current = hasTrend ? trend.trendCurrent : (trend.current?.weightKg ?? null);
  const change = hasTrend && first && last && inRange.length > 1 ? last.trend! - first.trend! : null;

  return (
    <Section
      title="Wohin dein Gewicht geht"
      action={
        <Link href="/progress/weight" className={cn(textLink, "-my-3")}>
          Gewicht
        </Link>
      }
    >
      {current === null ? (
        <p className="border-t border-border pt-3 text-body-sm text-muted-foreground">
          Noch kein Gewicht eingetragen. Ein Eintrag pro Woche reicht für einen ersten Trend.
        </p>
      ) : (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="numeric text-stat text-foreground">
              {formatNumber(current, { minFractionDigits: 1, maxFractionDigits: 1 })}
            </span>
            <span className="text-body-sm text-muted-foreground">
              kg {hasTrend ? "Trend" : "zuletzt gemessen"}
            </span>
            {change !== null && (
              <span className="ml-auto text-body-sm font-semibold text-foreground tabular">
                {formatWeightKg(change, { signed: true })} im Zeitraum
              </span>
            )}
          </p>
          {change !== null && first && last ? (
            <>
              <WeightTrendChart
                points={trend.points}
                goalKg={trend.goal?.targetKg ?? null}
                height={40}
                compact
              />
              {/* The two ends of the line, labelled directly. */}
              <p className="flex justify-between gap-3 text-caption text-muted-foreground tabular">
                <span>
                  {formatDateShort(first.date)} · {formatWeightKg(first.trend)}
                </span>
                <span className="text-right">heute · {formatWeightKg(last.trend)}</span>
              </p>
              {trend.goal && (
                <p className="text-body-sm text-muted-foreground">
                  {projectionText(trend.goal.targetKg, trend.goal.projectedDate, trend.goal.progress)}
                </p>
              )}
            </>
          ) : (
            <p className="text-body-sm text-muted-foreground">
              Ab drei Messungen zeigt Menta eine Trendlinie.
            </p>
          )}
        </div>
      )}
    </Section>
  );
}

function Expenditure({ report }: { report: EnergyBalanceReport }) {
  const { estimate, suggestion } = report;
  const requirements = estimate.status === "insufficient" ? requirementChecklist(estimate) : [];
  const done = requirements.filter((r) => r.done).length;

  return (
    <Section
      title="Was du verbrauchst"
      action={
        <Link href="/progress/energy" className={cn(textLink, "-my-3")}>
          Verbrauch
        </Link>
      }
    >
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        {estimate.status === "ok" ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="numeric text-stat text-foreground">
                {formatNumber(roundKcal(estimate.expenditureKcal))}
              </span>
              <span className="text-body-sm text-muted-foreground">kcal am Tag, geschätzt</span>
            </p>
            <ExpenditureRange
              size="md"
              className="mt-1.5"
              lowKcal={estimate.lowKcal}
              highKcal={estimate.highKcal}
              estimateKcal={estimate.expenditureKcal}
              targetKcal={report.currentTargetKcal}
            />
            {suggestion.status === "available" && (
              <p className="text-body-sm text-muted-foreground">
                Menta schlägt ein Tagesziel von{" "}
                <span className="font-semibold text-foreground tabular">
                  {formatNumber(suggestion.targetKcal)} kcal
                </span>{" "}
                vor.
              </p>
            )}
          </>
        ) : estimate.status === "insufficient" ? (
          <>
            <p className="text-body text-foreground">Noch keine Schätzung.</p>
            <p className="text-body-sm text-muted-foreground">
              {done} von {requirements.length} Voraussetzungen erfüllt.
            </p>
            <span aria-hidden className="flex gap-1">
              {/* One segment per requirement, filled from the left as they are met: it draws the count. */}
              {requirements.map((r, index) => (
                <span
                  key={r.kind}
                  className={cn("h-1.5 flex-1 rounded-full", index < done ? "bg-band-1" : "bg-band-free")}
                />
              ))}
            </span>
          </>
        ) : (
          <p className="text-body-sm text-muted-foreground">
            Aus den letzten Wochen lässt sich kein glaubhafter Wert berechnen.
          </p>
        )}
      </div>
    </Section>
  );
}

function Week({ review, today }: { review: Awaited<ReturnType<typeof getWeeklyReview>>; today: IsoDate }) {
  return (
    <Section
      title="Diese Woche"
      action={
        <Link href={`/progress/week/${weekStartOf(today)}`} className={cn(textLink, "-my-3")}>
          Wochenrückblick
        </Link>
      }
    >
      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <p className="text-body-sm text-muted-foreground">
          {review.averages
            ? `Bisher im Schnitt ${formatNumber(review.averages.kcal)} kcal am Tag.`
            : "Noch ist kein Tag abgeschlossen."}
        </p>
        <Link
          href={`/progress/week/${weekStartOf(today)}`}
          aria-label={`Wochenrückblick öffnen, ${review.days.filter((d) => d.entryCount > 0).length} Tage mit Einträgen`}
          className="-mx-1 grid grid-cols-7 rounded-control px-1 py-1.5 focus-ring hover:bg-accent"
        >
          {review.days.map((d) => (
            <span
              key={d.date}
              className="flex flex-col items-center gap-1.5 text-caption text-muted-foreground"
            >
              <span className={d.date === today ? "font-semibold text-foreground" : undefined}>
                {formatWeekdayShort(d.date).replace(".", "")}
              </span>
              {d.state === "future" ? (
                // Days to come keep their place, drawn as an outline only.
                <span aria-hidden className="h-12 w-4 rounded-full border border-dashed border-border" />
              ) : (
                <BandTrack
                  orientation="vertical"
                  className="h-12 w-4"
                  geometry={computeDayBand({
                    meals: d.meals.map((m) => ({ id: m.mealId, label: m.name, kcal: m.kcal })),
                    targetKcal: d.targetKcal,
                    activityKcal: d.activityKcal,
                  })}
                />
              )}
            </span>
          ))}
        </Link>
      </div>
    </Section>
  );
}
