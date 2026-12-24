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

/** Protein, carbs and fat as three quiet meters under the band. */
export function MacroMeters({ values, targets, className }: { values: MacroValues; targets: MacroValues; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-3 gap-4", className)}>
      {MACROS.map(({ key, tone }) => {
        const value = values[key];
        const target = targets[key];
        const progress = computeProgress(value, target);
        const label = nutrientLabel[tone];
        return (
          <li key={key} className="min-w-0">
            <p className="text-caption text-muted-foreground">{label}</p>
            <p className="tabular mt-0.5 text-body-sm text-muted-foreground">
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
              className="mt-1.5 h-1 overflow-hidden rounded-full bg-band-free"
            >
              <div
                className={cn("h-full rounded-full transition-[width] duration-300", toneFill[tone])}
                style={{ width: `${progress.fill * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
