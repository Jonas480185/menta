import Link from "next/link";

import type { DayBandGeometry, DayBandSegment } from "@/domain/day-band";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface TagesbandProps {
  /** From `computeDayBand`. */
  geometry: DayBandGeometry;
  /** Where a segment leads (e.g. the meal in the diary). Without it the band is not interactive. */
  hrefFor?: (id: string) => string;
  /** `lg` is the day's hero, `md` sits inside a page section. */
  size?: "lg" | "md";
  className?: string;
}

const percent = (fraction: number) => `${fraction * 100}%`;

/** The full-width calorie budget of one day: meals in order, free rest, target mark. */
export function Tagesband({ geometry, hrefFor, size = "lg", className }: TagesbandProps) {
  const { segments, mark, activityStart, status } = geometry;

  return (
    <div data-slot="tagesband" data-status={status} className={cn("flex flex-col", className)}>
      <p className="sr-only">{describeBand(geometry, !hrefFor)}</p>

      <div className="relative">
        <div
          className={cn(
            "relative overflow-hidden rounded-card bg-band-free",
            size === "lg" ? "h-18 lg:h-24" : "h-12",
          )}
        >
          {activityStart !== null && (
            <span
              aria-hidden
              className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(135deg,color-mix(in_oklab,var(--activity)_38%,transparent)_0_2px,transparent_2px_7px)]"
              style={{ left: percent(activityStart) }}
            />
          )}
          {activityStart !== null && (
            <span
              aria-hidden
              className="absolute inset-y-0 border-l-2 border-dashed border-band-mark/55"
              style={{ left: percent(activityStart) }}
            />
          )}
          {status === "empty" && (
            <span aria-hidden className="absolute inset-0 flex items-center px-4 text-body-sm text-muted-foreground">
              Noch nichts eingetragen
            </span>
          )}
          <ol aria-label="Mahlzeiten im Tagesband" className="absolute inset-0 origin-left animate-band-in">
            {segments.map((segment, index) => (
              <li
                key={segment.id}
                className="absolute inset-y-0 transition-[left,width] duration-300 ease-emphasized"
                style={{ left: percent(segment.start), width: percent(segment.width) }}
              >
                <Segment segment={segment} index={index} href={hrefFor?.(segment.id)} size={size} />
              </li>
            ))}
          </ol>
        </div>
        {/* Once meals cover it, two small ticks still show where the base target was. */}
        {activityStart !== null &&
          ["-top-1.5", "-bottom-1.5"].map((edge) => (
            <span
              key={edge}
              aria-hidden
              className={cn("pointer-events-none absolute h-1.5 w-0.5 -translate-x-1/2 bg-muted-foreground", edge)}
              style={{ left: percent(activityStart) }}
            />
          ))}
        {mark !== null && (
          <span
            aria-hidden
            data-slot="tagesband-mark"
            className={cn(
              "pointer-events-none absolute -inset-y-1.5 w-[3px] rounded-full bg-band-mark",
              mark < 0.995 ? "-translate-x-1/2" : "-translate-x-full",
            )}
            style={{ left: percent(mark) }}
          />
        )}
      </div>

      <BandAxis geometry={geometry} />
    </div>
  );
}

function Segment({
  segment,
  index,
  href,
  size,
}: {
  segment: DayBandSegment;
  index: number;
  href?: string;
  size: "lg" | "md";
}) {
  const alt = index % 2 === 1;
  const content = (
    <>
      <span aria-hidden className={cn("absolute inset-0", alt ? "bg-band-2" : "bg-band-1")} />
      {segment.within < 1 && (
        <span
          aria-hidden
          data-slot="tagesband-over"
          className={cn("absolute inset-y-0 right-0", alt ? "bg-band-over-2" : "bg-band-over-1")}
          style={{ left: percent(segment.within) }}
        />
      )}
      {/* Labels only where they fit whole; narrow segments are named by the meal list. */}
      <span aria-hidden className="relative flex h-full flex-col justify-center px-2 text-band-ink">
        <Fitting className={cn("text-caption font-semibold", size === "lg" && "lg:text-body-sm")}>{segment.label}</Fitting>
        <Fitting className={cn("tabular text-caption", size === "lg" && "lg:text-body-sm")}>
          {formatNumber(segment.kcal)}
        </Fitting>
      </span>
    </>
  );
  const classes = "relative block h-full w-full overflow-hidden border-r-2 border-background";

  return href ? (
    <Link
      href={href}
      aria-label={`${segment.label}: ${formatNumber(segment.kcal)} kcal`}
      title={`${segment.label}: ${formatNumber(segment.kcal)} kcal`}
      className={cn(
        classes,
        "transition-[filter] duration-150 hover:brightness-110 focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-band-ink",
      )}
    >
      {content}
    </Link>
  ) : (
    <span className={classes}>{content}</span>
  );
}

/**
 * One line that is shown completely or not at all. The text shares a wrapping row with a zero-width
 * spacer: if it does not fit beside it, it moves to a second line, which is clipped.
 */
function Fitting({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("flex h-[1.3em] flex-wrap overflow-hidden leading-[1.3]", className)}>
      <span className="h-full w-px" />
      <span className="whitespace-nowrap">{children}</span>
    </span>
  );
}

/** Numbers under the band. When over, the target label sits at the mark itself. */
function BandAxis({ geometry }: { geometry: DayBandGeometry }) {
  const { mark, activityStart, budgetKcal, eatenKcal, status } = geometry;
  if (mark === null) {
    return (
      <p className="tabular mt-2.5 text-caption text-muted-foreground">{formatNumber(eatenKcal)} kcal gegessen</p>
    );
  }
  // With counted activity the target is shown as its two parts, so the base stays recognisable.
  const activity = activityStart === null ? 0 : geometry.activityKcal;
  const target = activity
    ? `Ziel ${formatNumber(budgetKcal - activity)} + ${formatNumber(activity)} Aktivität`
    : `Ziel ${formatNumber(budgetKcal)}`;

  if (status === "over") {
    return (
      <p aria-hidden className="relative mt-2.5 h-4 text-caption">
        <span
          className="tabular absolute top-0 font-semibold whitespace-nowrap text-foreground"
          style={{ right: percent(1 - mark) }}
        >
          {target}
        </span>
      </p>
    );
  }
  return (
    <p aria-hidden className="tabular mt-2.5 flex justify-between gap-3 text-caption text-muted-foreground">
      <span>{formatNumber(eatenKcal)} gegessen</span>
      <span className="text-right">{target}</span>
    </p>
  );
}

/** The band in words, for screen readers. */
export function describeBand(geometry: DayBandGeometry, listMeals = false): string {
  const { segments, eatenKcal, budgetKcal, freeKcal, overKcal, status } = geometry;
  const total = budgetKcal
    ? `${formatNumber(eatenKcal)} von ${formatNumber(budgetKcal)} kcal gegessen, ${
        status === "over"
          ? `${formatNumber(overKcal)} kcal über dem Ziel`
          : `${formatNumber(freeKcal)} kcal übrig`
      }.`
    : `${formatNumber(eatenKcal)} kcal gegessen.`;
  if (!listMeals || segments.length === 0) return total;
  return `${total} ${segments.map((s) => `${s.label} ${formatNumber(s.kcal)} kcal`).join(", ")}.`;
}
