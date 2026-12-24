import type { DayBandGeometry } from "@/domain/day-band";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The one big number above the band: what is left, or how far past the target. */
export function BandBalance({ geometry, className }: { geometry: DayBandGeometry; className?: string }) {
  const { status, budgetKcal, freeKcal, overKcal, eatenKcal } = geometry;
  const over = status === "over";
  const value = !budgetKcal ? eatenKcal : over ? overKcal : freeKcal;
  const caption = !budgetKcal ? "kcal gegessen" : over ? "kcal über dem Ziel" : "kcal übrig";

  return (
    <p data-slot="band-balance" className={cn("flex flex-wrap items-baseline gap-x-2.5 gap-y-1", className)}>
      <span className={cn("numeric text-hero lg:text-hero-lg", over ? "text-over-strong" : "text-foreground")}>
        {formatNumber(value)}
      </span>
      <span className={cn("text-body font-medium", over ? "text-over-strong" : "text-muted-foreground")}>{caption}</span>
    </p>
  );
}
