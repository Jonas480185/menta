"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useOptimistic } from "react";

import { AddActivitySheet } from "@/components/activity/add-activity-sheet";
import { ruledList, addButtonClass } from "@/components/ui/tokens";
import { AddWaterButton } from "@/components/water/add-water-button";
import { formatWaterAmount } from "@/components/water/format";
import { changeLabel, MIN_ENTRIES_FOR_TREND } from "@/components/weight/copy";
import { LogWeightSheet } from "@/components/weight/log-weight-sheet";
import type { IsoDate } from "@/lib/dates";
import { formatKcal, formatRelativeDay, formatWeightKg, NBSP } from "@/lib/format";

export interface BodyListProps {
  today: IsoDate;
  water: { totalMl: number; goalMl: number };
  activity: {
    activeKcal: number;
    minutes: number;
    count: number;
    weightKg: number;
    weightIsFallback: boolean;
  };
  weight: {
    current: { date: IsoDate; weightKg: number } | null;
    trendCurrent: number | null;
    change7d: number | null;
    entries: Record<IsoDate, number>;
  };
}

/** Water, activity and weight as one grouped list: value on the left, the one action on the right. */
export function BodyList({ today, water, activity, weight }: BodyListProps) {
  const [waterMl, addOptimistic] = useOptimistic(water.totalMl, (total: number, ml: number) => total + ml);
  const hasTrend =
    Object.keys(weight.entries).length >= MIN_ENTRIES_FOR_TREND && weight.trendCurrent !== null;
  const kg = hasTrend ? weight.trendCurrent : (weight.current?.weightKg ?? null);
  const change = hasTrend && weight.change7d !== null ? changeLabel(weight.change7d, 7) : null;

  return (
    <ul className={ruledList}>
      <Row
        href="/activity#wasser"
        label="Wasser"
        value={formatWaterAmount(waterMl)}
        detail={water.goalMl > 0 ? `von ${formatWaterAmount(water.goalMl)}` : undefined}
        progress={water.goalMl > 0 ? Math.min(1, waterMl / water.goalMl) : undefined}
        action={
          <AddWaterButton
            date={today}
            variant="secondary"
            size="md"
            className="px-3 text-body-sm text-primary-strong"
            onOptimisticAdd={addOptimistic}
          />
        }
      />
      <Row
        href="/activity"
        label="Aktivität"
        value={activity.count > 0 ? formatKcal(Math.round(activity.activeKcal)) : "Noch keine"}
        detail={activity.count > 0 && activity.minutes > 0 ? `${activity.minutes}${NBSP}min` : undefined}
        action={
          <AddActivitySheet
            date={today}
            weightKg={activity.weightKg}
            weightIsFallback={activity.weightIsFallback}
            trigger={<AddButton label="Aktivität hinzufügen" />}
          />
        }
      />
      <Row
        href="/progress/weight"
        label="Gewicht"
        value={kg === null ? "Noch keines" : formatWeightKg(kg)}
        detail={
          change
            ? `Trend, ${change}`
            : weight.current
              ? `zuletzt ${relativeDayInSentence(weight.current.date, today)}`
              : undefined
        }
        action={
          <LogWeightSheet
            today={today}
            lastWeightKg={weight.current?.weightKg ?? null}
            existing={weight.entries}
            trigger={<AddButton label="Gewicht eintragen" />}
          />
        }
      />
    </ul>
  );
}

/** "Heute" and "Gestern" are adverbs mid-sentence; weekday names stay capitalised. */
function relativeDayInSentence(date: IsoDate, today: IsoDate): string {
  return formatRelativeDay(date, today).replace(/^(Heute|Gestern|Morgen)$/, (word) => word.toLowerCase());
}

/** Icon-only trigger; sheets pass their open handler through the spread props. */
function AddButton({ label, ...props }: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button type="button" className={addButtonClass} aria-label={label} {...props}>
      <Plus aria-hidden className="size-5" strokeWidth={2.25} />
    </button>
  );
}

function Row({
  href,
  label,
  value,
  detail,
  progress,
  action,
}: {
  href: string;
  label: string;
  value: string;
  detail?: string;
  progress?: number;
  action: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3">
      <Link
        href={href}
        className="group flex min-h-16 min-w-0 flex-1 flex-col justify-center rounded-sm py-3 focus-ring"
      >
        <span className="text-caption text-muted-foreground group-hover:underline">{label}</span>
        <span className="flex flex-wrap items-baseline gap-x-2 tabular" aria-live="polite">
          <span className="text-headline">{value}</span>
          {detail && <span className="text-body-sm text-muted-foreground">{detail}</span>}
        </span>
        {progress !== undefined && (
          <span aria-hidden className="mt-1.5 block h-1 max-w-48 overflow-hidden rounded-full bg-band-free">
            <span
              className="block h-full rounded-full bg-water transition-[width] duration-300"
              style={{ width: `${progress * 100}%` }}
            />
          </span>
        )}
      </Link>
      {action}
    </li>
  );
}
