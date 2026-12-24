import Link from "next/link";

import { type DayBandGeometry, type DayBandSegment, segmentLabel } from "@/domain/day-band";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface TagesbandProps {
  /** From `computeDayBand`. */
  geometry: DayBandGeometry;
  /** Where a segment leads (e.g. the meal in the diary). Without it the band is not interactive. */
  hrefFor?: (id: string) => string;
  /** `lg` is the day's hero, `md` sits inside a page section. */
  size?: "lg" | "md";
  /** A segment that is not logged yet, drawn with a dashed frame. */
  pendingId?: string;
  /** What an empty track says; a past or future day words it differently. */
  emptyLabel?: string;
  /** Off where the band itself already names what was eaten. */
  eatenOnAxis?: boolean;
  /** Word after the eaten total under the band; averages are not "gegessen" today. */
  eatenLabel?: string;
  /** Replaces the screen reader sentence where "übrig" would be wrong (an average day). */
  summary?: string;
  className?: string;
}

const percent = (fraction: number) => `${fraction * 100}%`;

/* Container classes per BAND_WIDTH_TIERS entry; spelled out so Tailwind can see them. */
const SHOW_FROM = [
  "block",
  "hidden @min-[21rem]/band:block",
  "hidden @min-[21.875rem]/band:block",
  "hidden @min-[25rem]/band:block",
  "hidden @min-[32.5rem]/band:block",
  "hidden @min-[40rem]/band:block",
  "hidden @min-[48rem]/band:block",
  "hidden @min-[56rem]/band:block",
  "hidden @min-[66rem]/band:block",
];
const HIDE_FROM = [
  "hidden",
  "@min-[21rem]/band:hidden",
  "@min-[21.875rem]/band:hidden",
  "@min-[25rem]/band:hidden",
  "@min-[32.5rem]/band:hidden",
  "@min-[40rem]/band:hidden",
  "@min-[48rem]/band:hidden",
  "@min-[56rem]/band:hidden",
  "@min-[66rem]/band:hidden",
];
const showFrom = (tier: number | null) => (tier === null ? "hidden" : SHOW_FROM[tier]);
const hideFrom = (tier: number | null) => (tier === null ? "" : HIDE_FROM[tier]);

/** The full-width calorie budget of one day: meals in order, free rest, target mark. */
export function Tagesband({
  geometry,
  hrefFor,
  size = "lg",
  pendingId,
  emptyLabel = "Noch nichts eingetragen",
  eatenOnAxis = true,
  eatenLabel = "gegessen",
  summary,
  className,
}: TagesbandProps) {
  const { segments, mark, activityStart, status } = geometry;
  const labels = segments.map((s) => segmentLabel(s.width, s.label, formatNumber(s.kcal)));
  // Under or on target the end of the band is the target, so a mark there would only look like a
  // stray cursor. It appears once something continues past it.
  const showMark = mark !== null && (status === "over" || mark < 0.995);

  return (
    <div data-slot="tagesband" data-status={status} className={cn("@container/band flex flex-col", className)}>
      <p className="sr-only">{summary ?? describeBand(geometry, !hrefFor)}</p>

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
              {emptyLabel}
            </span>
          )}
          <ol aria-label="Mahlzeiten im Tagesband" className="absolute inset-0 origin-left animate-band-in">
            {segments.map((segment, index) => (
              <li
                key={segment.id}
                className="absolute inset-y-0 transition-[left,width] duration-300 ease-emphasized"
                style={{ left: percent(segment.start), width: percent(segment.width) }}
              >
                <Segment segment={segment} label={labels[index]!} index={index} href={hrefFor?.(segment.id)} />
                {segment.id === pendingId && (
                  <span
                    aria-hidden
                    data-slot="tagesband-pending"
                    className="pointer-events-none absolute inset-y-0.5 right-1 left-0.5 rounded-sm border-2 border-dashed border-band-ink/70"
                  />
                )}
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
        {showMark && (
          <span
            aria-hidden
            data-slot="tagesband-mark"
            className="pointer-events-none absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-band-mark"
            // Barely over: keep the mark clear of the rounded corner.
            style={{ left: `min(${percent(mark)}, calc(100% - 0.5rem))` }}
          />
        )}
      </div>

      <BandLegend segments={segments} labels={labels} hrefFor={hrefFor} />
      <BandAxis geometry={geometry} showEaten={eatenOnAxis} eatenLabel={eatenLabel} />
    </div>
  );
}

/** The segment's colour, including the part past the target. Band and legend swatch share it. */
function SegmentFill({ within, alt }: { within: number; alt: boolean }) {
  return (
    <>
      <span aria-hidden className={cn("absolute inset-0", alt ? "bg-band-2" : "bg-band-1")} />
      {within < 1 && (
        <span
          aria-hidden
          data-slot="tagesband-over"
          className={cn("absolute inset-y-0 right-0", alt ? "bg-band-over-2" : "bg-band-over-1")}
          style={{ left: percent(within) }}
        />
      )}
    </>
  );
}

function Segment({
  segment,
  label,
  index,
  href,
}: {
  segment: DayBandSegment;
  /** First width tier with room for name and calories. */
  label: number | null;
  index: number;
  href?: string;
}) {
  const content = (
    <>
      <SegmentFill within={segment.within} alt={index % 2 === 1} />
      {/* Name and calories together, or else the number that leads to the legend entry. */}
      <span aria-hidden className="relative flex h-full flex-col justify-center px-1.5 text-band-ink @min-[40rem]/band:px-2">
        <span className={cn("text-caption leading-[1.3] whitespace-nowrap @min-[40rem]/band:text-body-sm", showFrom(label))}>
          <span className="block font-semibold">{segment.label}</span>
          <span className="tabular block">{formatNumber(segment.kcal)}</span>
        </span>
      </span>
      {label !== 0 && (
        <span
          aria-hidden
          data-slot="tagesband-number"
          className={cn(
            "tabular absolute inset-0 flex items-center justify-center text-caption font-bold text-band-ink",
            hideFrom(label),
          )}
        >
          {index + 1}
        </span>
      )}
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
 * Names every segment that only shows a number, in band order, keyed by a swatch in the segment's
 * colour with the same number. It repeats the segment links (which carry the accessible names) as a
 * comfortable touch target, so it stays out of the tab order.
 */
function BandLegend({
  segments,
  labels,
  hrefFor,
}: {
  segments: DayBandSegment[];
  labels: (number | null)[];
  hrefFor?: (id: string) => string;
}) {
  if (labels.every((from) => from === 0)) return null;
  return (
    <ul aria-hidden data-slot="tagesband-legend" className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
      {segments.map((segment, index) => {
        const from = labels[index]!;
        if (from === 0) return null;
        const text = (
          <>
            <span className="relative flex size-4.5 shrink-0 items-center justify-center overflow-hidden rounded-xs">
              <SegmentFill within={segment.within} alt={index % 2 === 1} />
              <span className="tabular relative font-bold text-band-ink">{index + 1}</span>
            </span>
            <span className="min-w-0 wrap-anywhere text-muted-foreground">{segment.label}</span>
            <span className="tabular font-semibold text-foreground">{formatNumber(segment.kcal)}</span>
          </>
        );
        const row = "flex items-center gap-1.5 text-caption";
        return (
          <li key={segment.id} data-segment={segment.id} className={cn("flex min-w-0 items-center", hideFrom(from))}>
            {hrefFor ? (
              // 44 px to touch, one line of text to the layout.
              <Link href={hrefFor(segment.id)} tabIndex={-1} className={cn(row, "focus-ring -my-3 min-h-11 min-w-11 rounded-sm hover:underline")}>
                {text}
              </Link>
            ) : (
              <span className={row}>{text}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Numbers under the band. When over, the target label sits at the mark itself. */
function BandAxis({ geometry, showEaten, eatenLabel }: { geometry: DayBandGeometry; showEaten: boolean; eatenLabel: string }) {
  const { mark, activityStart, budgetKcal, eatenKcal, status } = geometry;
  // Without a target the big number already says what was eaten.
  if (mark === null) return null;
  // With counted activity the target is shown as its two parts, so the base stays recognisable.
  const activity = activityStart === null ? 0 : geometry.activityKcal;
  const target = activity
    ? `Ziel ${formatNumber(budgetKcal - activity)} + ${formatNumber(activity)} Aktivität`
    : `Ziel ${formatNumber(budgetKcal)}`;

  const eaten = showEaten ? `${formatNumber(eatenKcal)} ${eatenLabel}` : "";

  if (status === "over") {
    // The row ends at the mark, so the target sits under it; with the mark far left the two
    // no longer fit side by side and wrap into two lines.
    return (
      <p
        aria-hidden
        className="tabular mt-2.5 flex min-w-24 flex-wrap justify-between gap-x-3 text-caption"
        style={{ width: percent(mark) }}
      >
        <span className="whitespace-nowrap text-muted-foreground">{eaten}</span>
        <span className="ml-auto text-right font-semibold text-foreground">{target}</span>
      </p>
    );
  }
  return (
    <p aria-hidden className="tabular mt-2.5 flex justify-between gap-3 text-caption text-muted-foreground">
      <span>{eaten}</span>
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
