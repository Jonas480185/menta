import { BandTrack } from "@/components/day-band";
import { Stat } from "@/components/ui/stat-tile";
import { computeDayBand } from "@/domain/day-band";
import type { RecipeAggregate } from "@/domain/recipes";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MacroSplit } from "./macro-split";

export interface RecipeNutritionSummaryProps {
  nutrition: RecipeAggregate;
  servings: number;
  /** "live" = compact heading for the builder, "detail" = large hero numbers. */
  variant?: "live" | "detail";
  /** Today's calorie target; shows what part of a day one portion is. */
  targetKcal?: number | null;
  className?: string;
}

/**
 * Per-portion hero (kcal, share of the day, macro split) and the facts about the whole recipe.
 * Purely presentational: values come from aggregateRecipe().
 */
export function RecipeNutritionSummary({
  nutrition,
  servings,
  variant = "detail",
  targetKcal,
  className,
}: RecipeNutritionSummaryProps) {
  const { perServing, totals, per100g, servingGrams, hasCookedWeight } = nutrition;
  const detail = variant === "detail";

  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <div>
        <p className="flex flex-wrap items-baseline gap-x-2.5 text-foreground">
          <span className={cn("numeric", detail ? "text-hero lg:text-hero-lg" : "text-stat")}>
            {formatNumber(perServing.kcal)}
          </span>
          <span className="text-body font-medium text-muted-foreground">kcal pro Portion</span>
        </p>
        {targetKcal ? <DayShare kcal={perServing.kcal} targetKcal={targetKcal} /> : null}
      </div>

      <MacroSplit proteinG={perServing.proteinG} carbsG={perServing.carbsG} fatG={perServing.fatG} />

      <div className="grid grid-cols-3 gap-4 border-t border-border pt-4">
        <Stat label="Gesamt" value={totals.kcal} unit="kcal" />
        <Stat label="Pro 100 g" value={per100g.kcal} unit="kcal" />
        <Stat
          label="Eine Portion"
          value={servingGrams > 0 ? `≈${NBSP}${formatNumber(servingGrams)}` : null}
          unit="g"
          hint={`${formatNumber(servings, { maxFractionDigits: 2 })} ${servings === 1 ? "Portion" : "Portionen"}${hasCookedWeight ? ", gekocht" : ""}`}
        />
      </div>
    </div>
  );
}

/** One portion on a day's band: the same grammar as Today, decorative next to its sentence. */
function DayShare({ kcal, targetKcal }: { kcal: number; targetKcal: number }) {
  const geometry = computeDayBand({ meals: [{ id: "portion", label: "Portion", kcal }], targetKcal });
  return (
    <div className="mt-3">
      <BandTrack geometry={geometry} className="h-3" />
      <p className="tabular mt-2 text-caption text-muted-foreground">
        {formatNumber((kcal / targetKcal) * 100)}
        {NBSP}% deines Tagesziels von {formatNumber(targetKcal)}
        {NBSP}kcal
      </p>
    </div>
  );
}
