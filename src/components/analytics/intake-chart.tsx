"use client";

import { useRef, useState } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatMonthYear } from "@/components/weight/copy";
import type { BucketSize, IntakeBucket } from "@/domain/progress";
import { formatDateShort, formatNumber, formatWeekdayShort, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";

type Metric = "kcal" | "protein";

const METRICS = {
  kcal: { unit: "kcal", value: (b: IntakeBucket) => b.kcal, target: (b: IntakeBucket) => b.targetKcal },
  protein: {
    unit: "g",
    value: (b: IntakeBucket) => b.proteinG,
    target: (b: IntakeBucket) => b.targetProteinG,
  },
} as const;

function bucketName(bucket: IntakeBucket, size: BucketSize): string {
  if (size === "day") return `${formatWeekdayShort(bucket.from)}, ${formatDateShort(bucket.from)}`;
  if (size === "month") return formatMonthYear(bucket.from);
  return `${formatDateShort(bucket.from)} bis ${formatDateShort(bucket.to)}`;
}

function axisLabel(bucket: IntakeBucket, size: BucketSize, count: number): string {
  if (size === "month") return formatDateShort(bucket.from).split(" ")[1]!;
  if (size === "day" && count <= 8) return formatWeekdayShort(bucket.from);
  const [, month, day] = bucket.from.split("-");
  return `${Number(day)}.${Number(month)}.`;
}

/** One bar in words: the readout above the chart and the accessible name of the column. */
function describe(bucket: IntakeBucket, size: BucketSize, metric: Metric): string {
  const { unit, value, target } = METRICS[metric];
  const v = value(bucket);
  const t = target(bucket);
  const name = bucketName(bucket, size);
  if (v === null) return `${name}: nichts eingetragen`;
  const average = size === "day" ? "" : "im Schnitt ";
  const days =
    size === "day" ? "" : `, ${bucket.loggedDays} ${bucket.loggedDays === 1 ? "Tag" : "Tage"} eingetragen`;
  const goal = t === null ? "" : `, Ziel ${formatNumber(t)}${NBSP}${unit}`;
  return `${name}: ${average}${formatNumber(v)}${NBSP}${unit}${goal}${days}`;
}

/**
 * History as upright bands: filled up to the target, past it in the over colour (protein in a
 * deeper blue), the target as a step line. One tab stop; arrow keys walk the columns.
 */
export function IntakeChart({ buckets, size }: { buckets: IntakeBucket[]; size: BucketSize }) {
  const [metric, setMetric] = useState<Metric>("kcal");
  const lastLogged = buckets.reduce((found, b, i) => (b.kcal === null ? found : i), buckets.length - 1);
  const [active, setActive] = useState<number | null>(null);
  const columns = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.min(active ?? lastLogged, buckets.length - 1);

  const { unit, value, target } = METRICS[metric];
  // A gap in the diary is not a gap in the goal: unlogged columns keep the neighbouring target.
  const own = buckets.map(target);
  const targets = own.map(
    (t, i) =>
      t ?? own.slice(0, i).findLast((v) => v !== null) ?? own.slice(i).find((v) => v !== null) ?? null,
  );
  const latestTarget = targets.findLast((t) => t !== null) ?? null;
  const max = Math.max(1, ...buckets.map((b) => value(b) ?? 0), ...targets.map((t) => t ?? 0)) * 1.08;
  const labelEvery = Math.ceil(buckets.length / (size === "month" ? 6 : buckets.length <= 8 ? 8 : 5));
  const direct = buckets.length <= 8;
  const gap = buckets.length > 40 ? "px-px" : buckets.length > 14 ? "px-0.5" : "px-1.5";

  const move = (to: number) => {
    const next = Math.max(0, Math.min(buckets.length - 1, to));
    setActive(next);
    columns.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl<Metric>
          size="sm"
          aria-label="Messgröße im Verlauf"
          value={metric}
          onValueChange={setMetric}
          options={[
            { value: "kcal", label: "Kalorien" },
            { value: "protein", label: "Protein" },
          ]}
        />
        {latestTarget !== null && (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground tabular">
            <span aria-hidden className="h-0.5 w-4 rounded-full bg-band-mark" />
            Ziel {formatNumber(latestTarget)}
            {NBSP}
            {unit}
          </p>
        )}
      </div>

      <p className="min-h-10 text-body-sm text-foreground tabular sm:min-h-5" aria-live="polite">
        {buckets[index] ? describe(buckets[index], size, metric) : ""}
      </p>

      <div
        role="group"
        aria-label={`${metric === "kcal" ? "Kalorien" : "Protein"} im Verlauf, mit den Pfeiltasten wechseln`}
        className="flex h-44 items-stretch lg:h-60"
      >
        {buckets.map((bucket, i) => {
          const v = value(bucket);
          const t = targets[i] ?? null;
          const height = v === null ? 0 : v / max;
          const inTarget = v === null || t === null || v <= t ? height : t / max;
          return (
            <button
              key={bucket.from}
              ref={(el) => {
                columns.current[i] = el;
              }}
              type="button"
              tabIndex={i === index ? 0 : -1}
              aria-label={describe(bucket, size, metric)}
              aria-current={i === index ? "true" : undefined}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
              onKeyDown={(e) => {
                const to =
                  e.key === "ArrowLeft"
                    ? i - 1
                    : e.key === "ArrowRight"
                      ? i + 1
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? buckets.length - 1
                          : null;
                if (to === null) return;
                e.preventDefault();
                move(to);
              }}
              className={cn(
                "relative min-w-0 flex-1 cursor-pointer rounded-xs focus-ring",
                gap,
                i === index && "bg-accent",
              )}
            >
              <span aria-hidden className="relative mx-auto block h-full max-w-9">
                {v === null ? (
                  <span className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-band-free" />
                ) : (
                  <span
                    className={cn(
                      "absolute inset-x-0 bottom-0 overflow-hidden rounded-t-xs",
                      metric === "kcal" ? "bg-band-over-1" : "bg-protein-deep",
                    )}
                    style={{ height: `${height * 100}%` }}
                  >
                    <span
                      className={cn(
                        "absolute inset-x-0 bottom-0",
                        metric === "kcal" ? "bg-band-1" : "bg-protein",
                      )}
                      style={{ height: `${height ? (inTarget / height) * 100 : 0}%` }}
                    />
                  </span>
                )}
                {direct && v !== null && (
                  <span
                    className="absolute inset-x-[-0.5rem] text-center text-caption text-muted-foreground tabular"
                    // Above the bar, but never on top of the target line.
                    style={{ bottom: `calc(${Math.max(height, t === null ? 0 : t / max) * 100}% + 3px)` }}
                  >
                    {formatNumber(v)}
                  </span>
                )}
              </span>
              {t !== null && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 h-0.5 translate-y-1/2 bg-band-mark"
                  style={{ bottom: `${(t / max) * 100}%` }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div aria-hidden className="flex border-t border-border pt-1.5">
        {buckets.map((bucket, i) => {
          // Counted from the newest bar, so the latest column is always labelled.
          const labelled = (buckets.length - 1 - i) % labelEvery === 0;
          return (
            <span key={bucket.from} className="relative h-4 min-w-0 flex-1">
              {labelled && (
                <span
                  className={cn(
                    "absolute top-0 text-caption whitespace-nowrap text-muted-foreground tabular",
                    buckets.length <= 14
                      ? "left-1/2 -translate-x-1/2"
                      : i === buckets.length - 1
                        ? "right-0"
                        : "left-0",
                  )}
                >
                  {axisLabel(bucket, size, buckets.length)}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
