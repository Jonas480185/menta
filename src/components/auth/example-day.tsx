import { BandBalance, MacroMeters, Tagesband } from "@/components/day-band";
import { ruledList } from "@/components/ui/tokens";
import { computeDayBand } from "@/domain/day-band";
import { EXAMPLE_DAY } from "@/domain/day-band/example";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The real day components with labelled example data: what the app looks like inside. */
export function ExampleDay() {
  const { meals, targetKcal, macros } = EXAMPLE_DAY;
  const geometry = computeDayBand({ meals, targetKcal });

  return (
    <figure aria-labelledby="example-day-caption" className="flex flex-col">
      <figcaption id="example-day-caption" className="text-body-sm font-medium text-muted-foreground">
        Ein Beispieltag<span className="lg:hidden"> im Ernährungstagebuch</span>
      </figcaption>
      <BandBalance geometry={geometry} className="mt-1" />
      <Tagesband geometry={geometry} className="mt-3" />

      {/* Phones keep to the band, so the form stays on the first screen. */}
      <div className="hidden lg:block">
        <MacroMeters values={macros.values} targets={macros.targets} className="mt-8" />
        <ul className={cn(ruledList, "mt-8")}>
          {meals.map((meal) => (
            <li key={meal.id} className="flex items-baseline gap-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-headline">{meal.label}</p>
                <p className="text-body-sm text-muted-foreground">{meal.foods}</p>
              </div>
              <p className="tabular text-body-sm text-muted-foreground">
                <span className="text-headline text-foreground">{formatNumber(meal.kcal)}</span>
                {NBSP}kcal
              </p>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
