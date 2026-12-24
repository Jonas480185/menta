import { ChevronDown } from "lucide-react";

import type { DetailNutrient } from "@/domain/diary";
import { formatNumber, NBSP } from "@/lib/format";

const grams = (value: number) => `${formatNumber(value, { maxFractionDigits: 1 })}${NBSP}g`;

/** Fiber, sugar, saturated fat and salt of the day, folded away until asked for. */
export function DayDetails({
  nutrients,
  entries,
  fiberTargetG,
}: {
  nutrients: DetailNutrient[];
  entries: number;
  fiberTargetG?: number | null;
}) {
  const incomplete = nutrients.some((n) => n.unknown > 0);
  return (
    <details className="group border-y border-border">
      <summary className="focus-ring flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-headline">Weitere Nährwerte</span>
          <span className="block text-body-sm text-muted-foreground">Ballaststoffe, Zucker, gesättigtes Fett, Salz</span>
        </span>
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <dl className="divide-y divide-border border-t border-border">
        {nutrients.map((n) => (
          <div key={n.key} data-nutrient={n.key} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-body-sm">
              {n.label}
              {n.grams !== null && n.unknown > 0 && (
                <span className="block text-caption text-muted-foreground">
                  {formatNumber(n.unknown)} von {formatNumber(entries)} Einträgen ohne Angabe
                </span>
              )}
            </dt>
            <dd className="tabular shrink-0 text-right text-body-sm">
              {n.grams === null ? (
                <span className="text-muted-foreground">unbekannt</span>
              ) : (
                <>
                  {n.unknown > 0 && <span className="text-muted-foreground">mindestens </span>}
                  <span className="font-semibold">{grams(n.grams)}</span>
                  {n.key === "fiber" && fiberTargetG ? (
                    <span className="text-muted-foreground"> von {grams(fiberTargetG)}</span>
                  ) : null}
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {incomplete && (
        <p className="pt-1 pb-3 text-caption text-muted-foreground">
          Nicht jedes Lebensmittel nennt diese Werte. Die Summen enthalten nur, was bekannt ist.
        </p>
      )}
    </details>
  );
}
