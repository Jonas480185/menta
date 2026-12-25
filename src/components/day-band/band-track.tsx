import type { DayBandGeometry } from "@/domain/day-band";
import { cn } from "@/lib/utils";

export interface BandTrackProps {
  geometry: DayBandGeometry;
  /** Show only this meal, at its place in the day, on an otherwise plain track. */
  highlightId?: string;
  /** `vertical` fills from the bottom (week strip). */
  orientation?: "horizontal" | "vertical";
  /** Size the track here, e.g. `h-1.5` or `h-10 w-2.5`. */
  className?: string;
}

const percent = (fraction: number) => `${fraction * 100}%`;

/** 6 px on the 40 px tracks of the week strip, part of which the rounded cap and the mark take. */
const MIN_VERTICAL_OVER = 0.15;

/**
 * The Tagesband in small: decorative, so the numbers next to it must say the same in text.
 * Used per meal (where in the day was it?) and per day (week strip).
 */
export function BandTrack({ geometry, highlightId, orientation = "horizontal", className }: BandTrackProps) {
  const vertical = orientation === "vertical";
  const { segments, status } = geometry;
  // An upright track is only a few dozen pixels high. A day barely over would leave a line floating
  // above a full bar, so the part past the target keeps a visible height.
  const over = status === "over";
  const mark =
    vertical && over && geometry.mark !== null
      ? Math.min(geometry.mark, 1 - MIN_VERTICAL_OVER)
      : geometry.mark;
  const withinOf = (s: (typeof segments)[number]) =>
    vertical && over && mark !== null ? Math.min(1, Math.max(0, (mark - s.start) / s.width)) : s.within;
  const place = (start: number, width: number): React.CSSProperties =>
    vertical
      ? { bottom: percent(start), height: percent(width) }
      : { left: percent(start), width: percent(width) };

  return (
    <span aria-hidden data-slot="band-track" className={cn("relative block", className)}>
      <span className="absolute inset-0 overflow-hidden rounded-full bg-band-free">
        {segments
          .filter((s) => highlightId === undefined || s.id === highlightId)
          .map((s) => (
            <span
              key={s.id}
              className={cn("absolute", vertical ? "inset-x-0" : "inset-y-0")}
              style={place(s.start, s.width)}
            >
              <span className="absolute inset-0 bg-band-1" />
              {withinOf(s) < 1 && (
                <span
                  data-slot="band-track-over"
                  className="absolute bg-band-over-1"
                  style={
                    vertical
                      ? { inset: 0, bottom: percent(withinOf(s)) }
                      : { inset: 0, left: percent(withinOf(s)) }
                  }
                />
              )}
            </span>
          ))}
      </span>
      {mark !== null && mark < 0.995 && (
        <span
          className={cn(
            "absolute rounded-full bg-band-mark",
            vertical ? "-inset-x-1 h-0.5 translate-y-1/2" : "-inset-y-0.5 w-0.5 -translate-x-1/2",
          )}
          style={vertical ? { bottom: percent(mark) } : { left: percent(mark) }}
        />
      )}
    </span>
  );
}
