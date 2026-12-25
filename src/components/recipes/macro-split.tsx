import { macroEnergySplit } from "@/domain/recipes";
import { formatGrams, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

const MACROS = [
  { key: "protein", field: "proteinG", label: "Protein", fill: "bg-protein", strong: "text-protein-strong" },
  { key: "carbs", field: "carbsG", label: "Kohlenhydrate", fill: "bg-carbs", strong: "text-carbs-strong" },
  { key: "fat", field: "fatG", label: "Fett", fill: "bg-fat", strong: "text-fat-strong" },
] as const;

const SHORT = { protein: "P", carbs: "KH", fat: "F" } as const;

export interface MacroSplitProps {
  proteinG: number;
  carbsG: number;
  fatG: number;
  className?: string;
}

/** The share of energy from protein, carbs and fat as one thin bar. */
export function SplitBar({ proteinG, carbsG, fatG, className }: MacroSplitProps) {
  const split = macroEnergySplit({ proteinG, carbsG, fatG });
  const hasMacros = split.protein + split.carbs + split.fat > 0;
  const description = MACROS.map((m) => `${m.label} ${formatPercent(split[m.key])}`).join(", ");

  return (
    <span
      role="img"
      aria-label={hasMacros ? `Energieverteilung: ${description}` : "Noch keine Makronährstoffe"}
      className={cn("flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-band-free", className)}
    >
      {hasMacros &&
        MACROS.map((m) =>
          split[m.key] > 0 ? (
            <span
              key={m.key}
              className={cn(
                "h-full transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none",
                m.fill,
              )}
              style={{ flexGrow: split[m.key], flexBasis: 0 }}
            />
          ) : null,
        )}
    </span>
  );
}

/**
 * Energy split of a dish: the bar plus a three-column legend with grams and percentage.
 * No targets: recipes describe food, not progress.
 */
export function MacroSplit({ proteinG, carbsG, fatG, className }: MacroSplitProps) {
  const values = { proteinG, carbsG, fatG };
  const split = macroEnergySplit(values);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <SplitBar {...values} />
      <dl className="grid grid-cols-3 gap-4">
        {MACROS.map((m) => (
          <div key={m.key} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", m.fill)} />
              <span className="break-words">{m.label}</span>
            </dt>
            <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-stat-sm text-foreground tabular">{formatGrams(values[m.field])}</span>
              <span className={cn("text-caption tabular", m.strong)}>{formatPercent(split[m.key])}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** "P 38 g, KH 38 g, F 12 g" with the macro colours as dots, for list rows and previews. */
export function MacroLine({ proteinG, carbsG, fatG, className }: MacroSplitProps) {
  const values = { proteinG, carbsG, fatG };
  return (
    <span className={cn("flex flex-wrap gap-x-3 gap-y-0.5 text-caption text-muted-foreground", className)}>
      {MACROS.map((m) => (
        <span key={m.key} className="flex items-center gap-1 whitespace-nowrap tabular">
          <span aria-hidden className={cn("size-1.5 rounded-full", m.fill)} />
          <span aria-hidden>{SHORT[m.key]}</span>
          <span className="sr-only">{m.label}</span>
          {formatGrams(values[m.field])}
        </span>
      ))}
    </span>
  );
}
