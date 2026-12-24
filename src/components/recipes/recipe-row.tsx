import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { focusRingInset } from "@/components/ui/tokens";
import { formatPortions } from "@/domain/recipes";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecipeListItem } from "@/server/services/recipes";

import { MacroLine, SplitBar } from "./macro-split";

/** One recipe in the list: name, kcal per portion and where that energy comes from. */
export function RecipeRow({ recipe }: { recipe: RecipeListItem }) {
  const p = recipe.perServing;
  return (
    <Link
      href={`/recipes/${recipe.id}`}
      className={cn(
        "-mx-3 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 rounded-control px-3 py-4 transition-colors hover:bg-accent lg:grid-cols-[minmax(0,1fr)_16rem_7rem_auto] lg:gap-x-8",
        focusRingInset,
      )}
    >
      <span className="min-w-0">
        <span className="block text-headline break-words text-foreground">{recipe.name}</span>
        <span className="block text-body-sm text-muted-foreground">
          {formatPortions(recipe.servings)}, {recipe.ingredientCount === 1 ? "1 Zutat" : `${recipe.ingredientCount} Zutaten`}
        </span>
      </span>
      {p && (
        <span className="col-span-full row-start-2 flex flex-col gap-2 lg:col-span-1 lg:col-start-2 lg:row-start-1">
          <SplitBar proteinG={p.proteinG} carbsG={p.carbsG} fatG={p.fatG} />
          <MacroLine proteinG={p.proteinG} carbsG={p.carbsG} fatG={p.fatG} />
        </span>
      )}
      <span className="col-start-2 row-start-1 text-right lg:col-start-3">
        <span className="tabular block text-stat-sm text-foreground">{p ? formatNumber(p.kcal) : "–"}</span>
        <span className="block text-caption text-muted-foreground">kcal je Portion</span>
      </span>
      <ChevronRight aria-hidden className="col-start-3 row-start-1 size-5 text-muted-foreground/60 lg:col-start-4" />
    </Link>
  );
}
