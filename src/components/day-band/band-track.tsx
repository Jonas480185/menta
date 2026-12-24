import type { DayBandGeometry } from "@/domain/day-band";
import { cn } from "@/lib/utils";

export interface BandTrackProps {
  geometry: DayBandGeometry;
  /** Show only this meal in mint, at its place in the day; the other meals stay as quiet context. */
  highlightId?: string;
  /** `vertical` fills from the bottom (week strip). */
  orientation?: "horizontal" | "vertical";
  /** Size the track here, e.g. `h-1.5` or `h-10 w-2.5`. */
  className?: string;
}

const percent = (fraction: number) => `${fraction * 100}%`;

/**
 * The Tagesband in small: decorative, so the numbers next to it must say the same in text.
 * Used per meal (where in the day was it?) and per day (week strip).
 */
export function BandTrack({ geometry, highlightId, orientation = "horizontal", className }: BandTrackProps) {
  const vertical = orientation === "vertical";
  const { segments, mark } = geometry;
  const place = (start: number, width: number): React.CSSProperties =>
    vertical ? { bottom: percent(start), height: percent(width) } : { left: percent(start), width: percent(width) };

  return (
    <span aria-hidden data-slot="band-track" className={cn("relative block", className)}>
      <span className="absolute inset-0 overflow-hidden rounded-full bg-band-free">
        {segments.map((s) => {
          const dimmed = highlightId !== undefined && s.id !== highlightId;
          return (
            <span key={s.id} className={cn("absolute", vertical ? "inset-x-0" : "inset-y-0")} style={place(s.start, s.width)}>
              <span className={cn("absolute inset-0", dimmed ? "bg-foreground/8" : "bg-band-1")} />
              {!dimmed && s.within < 1 && (
                <span className="absolute bg-band-over-1" style={vertical ? { inset: 0, bottom: percent(s.within) } : { inset: 0, left: percent(s.within) }} />
              )}
            </span>
          );
        })}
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
