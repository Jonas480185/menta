"use client";

import { useState } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ruledList } from "@/components/ui/tokens";
import type { ReviewFood } from "@/domain/weekly-review";
import { formatGrams, formatKcal, formatNumber, formatPercent } from "@/lib/format";

type Measure = "kcal" | "protein";

/** The foods the week was made of, by calories or protein, with their share as a thin bar. */
export function TopFoods({ byKcal, byProtein }: { byKcal: ReviewFood[]; byProtein: ReviewFood[] }) {
  const [measure, setMeasure] = useState<Measure>("kcal");
  const foods = measure === "kcal" ? byKcal : byProtein;
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl<Measure>
        size="sm"
        className="self-start"
        aria-label="Lebensmittel sortieren nach"
        value={measure}
        onValueChange={setMeasure}
        options={[
          { value: "kcal", label: "Kalorien" },
          { value: "protein", label: "Protein" },
        ]}
      />
      <ol aria-label="Häufigste Lebensmittel" className={ruledList}>
        {foods.map((food) => {
          const share = measure === "kcal" ? food.kcalShare : food.proteinShare;
          return (
            <li key={food.key} className="py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-medium wrap-anywhere">{food.name}</span>
                <span className="shrink-0 font-semibold tabular">
                  {measure === "kcal" ? formatKcal(food.kcal) : formatGrams(food.proteinG)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-band-free">
                  <span
                    className={measure === "kcal" ? "block h-full bg-band-1" : "block h-full bg-protein"}
                    style={{ width: `${share * 100}%` }}
                  />
                </span>
                <span className="w-36 shrink-0 text-right text-caption text-muted-foreground tabular">
                  {formatNumber(food.count)} × · {formatPercent(share)} der Woche
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
