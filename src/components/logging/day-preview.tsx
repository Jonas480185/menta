import { Tagesband } from "@/components/day-band";
import { computeDayBand, type DayBandInput } from "@/domain/day-band";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the band of the chosen day looks like before the new food is logged. */
export interface PreviewDay {
  meals: DayBandInput["meals"];
  targetKcal: number | null;
  activityKcal: number;
  isToday: boolean;
}

/** The day band after logging, with the pending amount as its last segment. */
export function DayPreview({
  day,
  addedKcal,
  className,
}: {
  day: PreviewDay;
  addedKcal: number;
  className?: string;
}) {
  const geometry = computeDayBand({
    meals: [...day.meals, { id: "pending", label: "Neu", kcal: addedKcal }],
    targetKcal: day.targetKcal,
    activityKcal: day.activityKcal,
  });
  const over = geometry.status === "over";
  const value = !geometry.budgetKcal ? geometry.eatenKcal : over ? geometry.overKcal : geometry.freeKcal;
  const caption = !geometry.budgetKcal ? "kcal insgesamt" : over ? "kcal über dem Ziel" : "kcal übrig";

  return (
    <section aria-label="Tag nach dem Loggen" className={cn("flex flex-col gap-2", className)}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm text-muted-foreground">
        <span>{day.isToday ? "Heute danach" : "Der Tag danach"}</span>
        <span className={cn(over && "text-over-strong")}>
          <span className="text-headline text-foreground tabular">{formatNumber(value)}</span> {caption}
        </span>
      </p>
      <Tagesband geometry={geometry} size="md" pendingId="pending" />
    </section>
  );
}
