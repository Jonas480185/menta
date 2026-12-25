import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const roundKcal = (kcal: number) => Math.round(kcal / 10) * 10;

export interface ExpenditureRangeProps {
  lowKcal: number;
  highKcal: number;
  estimateKcal: number;
  targetKcal?: number | null;
  formulaKcal?: number | null;
  size?: "lg" | "md";
  className?: string;
}

/** Glyphs shared by the drawing and its key, so the two cannot drift apart. */
function Marker({ kind }: { kind: "estimate" | "target" | "formula" }) {
  if (kind === "estimate") return <span className="h-full w-1 rounded-full bg-foreground" />;
  // Drawn as a line so that the dashes stay dashes at the size of the key, too.
  if (kind === "target")
    return (
      <svg className="h-full w-0.5 overflow-visible">
        <line
          x1="1"
          x2="1"
          y1="0"
          y2="100%"
          strokeWidth="2"
          strokeDasharray="3 2.5"
          className="stroke-band-mark"
        />
      </svg>
    );
  return <span className="size-2.5 rotate-45 border-2 border-foreground bg-background" />;
}

/**
 * The estimate as what it is: a span of plausible values with the most likely one marked, next to
 * the calorie target and the formula value on the same axis.
 */
export function ExpenditureRange({
  lowKcal,
  highKcal,
  estimateKcal,
  targetKcal = null,
  formulaKcal = null,
  size = "lg",
  className,
}: ExpenditureRangeProps) {
  const low = roundKcal(lowKcal);
  const high = roundKcal(highKcal);
  const marks = [low, high, targetKcal, formulaKcal].filter((v): v is number => v !== null);
  const from = Math.floor((Math.min(...marks) - 150) / 100) * 100;
  const to = Math.ceil((Math.max(...marks) + 150) / 100) * 100;
  const at = (kcal: number) => `${((kcal - from) / (to - from)) * 100}%`;
  const keys = [
    { kind: "estimate" as const, label: "Schätzwert", value: roundKcal(estimateKcal) },
    ...(targetKcal === null ? [] : [{ kind: "target" as const, label: "Dein Tagesziel", value: targetKcal }]),
    ...(formulaKcal === null
      ? []
      : [{ kind: "formula" as const, label: "Verbrauch laut Formel", value: roundKcal(formulaKcal) }]),
  ];

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="sr-only">
        Der Verbrauch liegt wahrscheinlich zwischen {formatNumber(low)} und {formatNumber(high)} kcal pro Tag.{" "}
        {keys.map((k) => `${k.label}: ${formatNumber(k.value)} kcal.`).join(" ")}
      </p>
      <div aria-hidden>
        <div className={cn("relative rounded-control bg-band-free", size === "lg" ? "h-14" : "h-7")}>
          <span
            className="absolute inset-y-0 rounded-sm border-x-2 border-foreground/45 bg-foreground/15"
            style={{ left: at(low), right: `calc(100% - ${at(high)})` }}
          />
          <span
            className="absolute inset-y-1 flex -translate-x-1/2 justify-center"
            style={{ left: at(roundKcal(estimateKcal)) }}
          >
            <Marker kind="estimate" />
          </span>
          {targetKcal !== null && (
            <span
              className="absolute -inset-y-1.5 flex -translate-x-1/2 justify-center"
              style={{ left: at(targetKcal) }}
            >
              <Marker kind="target" />
            </span>
          )}
          {formulaKcal !== null && (
            <span
              className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2"
              style={{ left: at(roundKcal(formulaKcal)) }}
            >
              <Marker kind="formula" />
            </span>
          )}
        </div>
        {/* The ends of the range are labelled where they are. */}
        <div className="relative mt-2 h-4 text-caption text-muted-foreground tabular">
          <span className="absolute -translate-x-1/2" style={{ left: at(low) }}>
            {formatNumber(low)}
          </span>
          <span className="absolute -translate-x-1/2" style={{ left: at(high) }}>
            {formatNumber(high)}
          </span>
        </div>
      </div>
      <ul aria-hidden className="flex flex-wrap gap-x-5 gap-y-1.5">
        {keys.map((k) => (
          <li key={k.kind} className="flex items-center gap-2 text-caption text-muted-foreground">
            <span className="flex h-4 w-3 items-center justify-center">
              <Marker kind={k.kind} />
            </span>
            {k.label}
            <span className="font-semibold text-foreground tabular">{formatNumber(k.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
