import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { focusRingInset } from "@/components/ui/tokens";
import { formatPortions } from "@/domain/recipes";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecipeListItem } from "@/server/services/recipes";

import { MacroLine } from "./macro-split";

/** One recipe in the list: name, kcal per portion and where that energy comes from. */
export function RecipeRow({ recipe }: { recipe: RecipeListItem }) {
  const p = recipe.perServing;
  return (
    <Link
      href={`/recipes/${recipe.id}`}
      className={cn(
        "-mx-3 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 rounded-control px-3 py-4 transition-colors hover:bg-accent lg:gap-x-8",
        focusRingInset,
      )}
    >
      <span className="min-w-0">
        <span className="block text-headline break-words hyphens-auto text-foreground">{recipe.name}</span>
        {/* One line of facts: how much it makes and what one portion holds. */}
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-body-sm text-muted-foreground">
          <span>{formatPortions(recipe.servings)}</span>
          {p && <MacroLine proteinG={p.proteinG} carbsG={p.carbsG} fatG={p.fatG} />}
        </span>
      </span>
      <span className="text-right">
        <span className="tabular block text-stat-sm text-foreground">{p ? formatNumber(p.kcal) : "–"}</span>
        <span className="block text-caption text-muted-foreground">kcal pro Portion</span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-muted-foreground/60" />
    </Link>
  );
}
