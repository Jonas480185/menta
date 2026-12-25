import { MacroMeters } from "@/components/day-band";
import { DayPreview, type PreviewDay } from "@/components/logging/day-preview";
import { Stat } from "@/components/ui/stat-tile";
import type { RecipeAggregate } from "@/domain/recipes";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MacroSplit } from "./macro-split";

export interface RecipeNutritionSummaryProps {
  nutrition: RecipeAggregate;
  /** "live" = compact heading for the builder, "detail" = large hero numbers. */
  variant?: "live" | "detail";
  /** Today as it stands, to show what one portion does to it. Left out while there is no target. */
  today?: { day: PreviewDay; targets: React.ComponentProps<typeof MacroMeters>["targets"] } | null;
  className?: string;
}

/**
 * Per-portion hero (kcal, share of the day, macro split) and the facts about the whole recipe.
 * Purely presentational: values come from aggregateRecipe().
 */
export function RecipeNutritionSummary({
  nutrition,
  variant = "detail",
  today,
  className,
}: RecipeNutritionSummaryProps) {
  const { perServing, totals, per100g, servingGrams, hasCookedWeight } = nutrition;
  const detail = variant === "detail";

  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <p className="flex flex-wrap items-baseline gap-x-2.5 text-foreground">
        <span className={cn("numeric", detail ? "text-hero lg:text-hero-lg" : "text-stat")}>
          {formatNumber(perServing.kcal)}
        </span>
        <span className="text-body font-medium text-muted-foreground">kcal pro Portion</span>
      </p>

      {today ? (
        <>
          <MacroMeters values={perServing} targets={today.targets} />
          <DayPreview day={today.day} addedKcal={perServing.kcal} />
        </>
      ) : (
        <MacroSplit proteinG={perServing.proteinG} carbsG={perServing.carbsG} fatG={perServing.fatG} />
      )}

      <div className="grid grid-cols-3 gap-4 border-t border-border pt-4">
        <Stat label="Gesamt" value={totals.kcal} unit="kcal" />
        <Stat label="Pro 100 g" value={per100g.kcal} unit="kcal" />
        <Stat
          label="Eine Portion"
          value={servingGrams > 0 ? `≈${NBSP}${formatNumber(servingGrams)}` : null}
          unit="g"
          hint={hasCookedWeight ? "gekocht" : undefined}
        />
      </div>
    </div>
  );
}
