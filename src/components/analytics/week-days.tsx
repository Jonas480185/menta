import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Tagesband } from "@/components/day-band";
import { ruledList, textLink } from "@/components/ui/tokens";
import { computeDayBand } from "@/domain/day-band";
import { scaleDayBar } from "@/domain/progress";
import type { ReviewDay, WeeklyReview } from "@/domain/weekly-review";
import { formatDateLong, formatKcal, formatNumber, formatWeekdayShort } from "@/lib/format";
import { cn } from "@/lib/utils";

const percent = (share: number) => `${share * 100}%`;

/** The day's band on the week's common scale. Decorative: the row says the same in words. */
function DayBar({
  day,
  scaleKcal,
  numberOf,
}: {
  day: ReviewDay;
  scaleKcal: number;
  numberOf: (mealId: string) => number;
}) {
  const bar = scaleDayBar(
    day.meals.map((m) => ({ id: m.mealId, kcal: m.kcal })),
    day.budgetKcal,
    scaleKcal,
  );
  const empty = bar.segments.length === 0;
  return (
    <span aria-hidden className="relative block h-7 min-w-0 flex-1">
      {bar.mark !== null && day.state !== "future" && (
        <span
          className="absolute inset-y-0 left-0 rounded-sm bg-band-free"
          style={{ width: percent(bar.mark) }}
        />
      )}
      {day.state === "future" && (
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
      )}
      {bar.segments.map((segment, i) => (
        <span
          key={segment.id}
          className={cn(
            "absolute inset-y-0 overflow-hidden border-r-2 border-background",
            i === 0 && "rounded-l-sm",
            i === bar.segments.length - 1 && "rounded-r-sm",
          )}
          style={{ left: percent(segment.start), width: percent(segment.width) }}
        >
          <span className={cn("absolute inset-0", i % 2 ? "bg-band-2" : "bg-band-1")} />
          {segment.within < 1 && (
            <span
              className={cn("absolute inset-y-0 right-0", i % 2 ? "bg-band-over-2" : "bg-band-over-1")}
              style={{ left: percent(segment.within) }}
            />
          )}
          {/* About 14 px on a phone, the least a digit needs. */}
          {segment.width >= 0.07 && (
            <span className="relative flex h-full items-center justify-center text-caption font-semibold text-band-ink tabular">
              {numberOf(segment.id)}
            </span>
          )}
        </span>
      ))}
      {empty && (day.state === "empty" || day.state === "running") && (
        <span className="absolute inset-0 flex items-center px-2 text-caption text-muted-foreground">
          {day.state === "running" ? "noch nichts heute" : "nichts eingetragen"}
        </span>
      )}
      {bar.mark !== null && day.state !== "future" && (
        <span
          className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-band-mark"
          style={{ left: percent(bar.mark) }}
        />
      )}
    </span>
  );
}

function dayInWords(day: ReviewDay): string {
  const name = formatDateLong(day.date);
  if (day.state === "future") return `${name}: liegt noch vor dir`;
  const running = day.state === "running" ? ", läuft noch" : "";
  if (day.entryCount === 0) return `${name}: nichts eingetragen${running}`;
  const budget = day.budgetKcal === null ? "" : `, Ziel ${formatKcal(day.budgetKcal)}`;
  return `${name}: ${formatKcal(day.kcal)}${budget}${running}`;
}

/**
 * Seven days as bands on one scale. A day with entries opens into its full Tagesband, where every
 * meal is named.
 */
export function WeekDays({ days, mealKey }: { days: ReviewDay[]; mealKey: WeeklyReview["mealKey"] }) {
  const numberOf = (mealId: string) => mealKey.findIndex((m) => m.mealId === mealId) + 1;
  const scale = Math.max(1, ...days.map((d) => Math.max(d.kcal, d.budgetKcal ?? 0)));
  const row = "flex min-h-12 items-center gap-3 py-2";

  return (
    <ol aria-label="Die sieben Tage" className={ruledList}>
      {days.map((day) => {
        const content = (
          <>
            <span aria-hidden className="w-11 shrink-0 text-caption text-muted-foreground">
              <span className={cn("block font-semibold", day.state === "running" && "text-foreground")}>
                {formatWeekdayShort(day.date).replace(".", "")}
              </span>
              <span className="tabular">{Number(day.date.slice(8))}.</span>
            </span>
            <DayBar day={day} scaleKcal={scale} numberOf={numberOf} />
            <span
              aria-hidden
              className="w-12 shrink-0 text-right text-body-sm font-semibold text-foreground tabular"
            >
              {day.entryCount > 0 ? formatNumber(day.kcal) : ""}
            </span>
            <span className="sr-only">{dayInWords(day)}</span>
          </>
        );

        if (day.entryCount === 0) {
          return (
            <li key={day.date} className={row}>
              {content}
              <span aria-hidden className="w-4 shrink-0" />
            </li>
          );
        }
        const geometry = computeDayBand({
          meals: day.meals.map((m) => ({
            id: m.mealId,
            label: m.name,
            kcal: m.kcal,
            no: numberOf(m.mealId),
          })),
          targetKcal: day.targetKcal,
          activityKcal: day.activityKcal,
        });
        return (
          <li key={day.date}>
            <details className="group">
              <summary
                className={cn(
                  row,
                  "cursor-pointer list-none rounded-sm focus-ring hover:bg-accent [&::-webkit-details-marker]:hidden",
                )}
              >
                {content}
                <ChevronDown
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                />
              </summary>
              <div className="pt-2 pb-4">
                <Tagesband size="md" geometry={geometry} hrefFor={(id) => `/diary/${day.date}#meal-${id}`} />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
                  <p className="text-body-sm text-muted-foreground">
                    Protein{" "}
                    <span className="font-semibold text-foreground tabular">
                      {formatNumber(day.proteinG)} g
                    </span>
                    {day.proteinTargetG !== null && ` von ${formatNumber(day.proteinTargetG)} g`}
                  </p>
                  <Link href={`/diary/${day.date}`} className={textLink}>
                    Tag im Tagebuch
                  </Link>
                </div>
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
