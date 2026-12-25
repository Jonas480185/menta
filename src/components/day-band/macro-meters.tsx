import { computeProgress, describeProgress } from "@/components/ui/progress-math";
import { nutrientLabel, toneFill } from "@/components/ui/tokens";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";

type MacroValues = { proteinG: number; carbsG: number; fatG: number };

const MACROS = [
  { key: "proteinG", tone: "protein" },
  { key: "carbsG", tone: "carbs" },
  { key: "fatG", tone: "fat" },
] as const;

/* Spelled out so Tailwind can see them. */
const OVER_FILL = { protein: "bg-protein-deep", carbs: "bg-carbs-deep", fat: "bg-fat-deep" } as const;

/**
 * Protein, carbs and fat as three quiet meters under the band, in the band's grammar: past the
 * target the track spans the value, a tick marks the target and the rest is a deeper step.
 */
export function MacroMeters({
  values,
  targets,
  className,
}: {
  values: MacroValues;
  targets: MacroValues;
  className?: string;
}) {
  return (
    <ul className={cn("grid grid-cols-3 gap-4", className)}>
      {MACROS.map(({ key, tone }) => {
        const value = values[key];
        const target = targets[key];
        const progress = computeProgress(value, target);
        const label = nutrientLabel[tone];
        const over = target > 0 && Math.round(value - target) >= 1 ? Math.round(value - target) : 0;
        // Barely over still has to show a visible end past the tick.
        const targetAt = over ? Math.min(0.94, target / value) : 1;
        return (
          <li key={key} className="min-w-0">
            <p className="text-caption text-muted-foreground">{label}</p>
            <p className="mt-0.5 text-body-sm text-muted-foreground tabular">
              <span className="text-body font-semibold text-foreground">{formatNumber(value)}</span>
              {" / "}
              {formatNumber(target)}
              {NBSP}g
            </p>
            <div
              role="progressbar"
              aria-label={label}
              aria-valuemin={0}
              aria-valuemax={Math.round(target)}
              aria-valuenow={Math.round(Math.min(value, target))}
              aria-valuetext={describeProgress(value, target, { unit: "g" })}
              className="relative mt-1.5 h-1"
            >
              <div className="absolute inset-0 overflow-hidden rounded-full bg-band-free">
                <div
                  className={cn(
                    "h-full transition-[width] duration-300",
                    over ? null : "rounded-full",
                    toneFill[tone],
                  )}
                  style={{ width: `${(over ? targetAt : progress.fill) * 100}%` }}
                />
                {over > 0 && (
                  <div
                    className={cn("absolute inset-y-0 right-0", OVER_FILL[tone])}
                    style={{ left: `${targetAt * 100}%` }}
                  />
                )}
              </div>
              {over > 0 && (
                <span
                  data-slot="macro-target"
                  className="absolute -inset-y-[3px] w-0.5 -translate-x-1/2 rounded-full bg-band-mark"
                  style={{ left: `${targetAt * 100}%` }}
                />
              )}
            </div>
            {over > 0 && (
              <p aria-hidden className="mt-1.5 text-right text-caption text-muted-foreground tabular">
                +{formatNumber(over)}
                {NBSP}g
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
