"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { BandTrack } from "@/components/day-band";
import { computeDayBand, type DayBandGeometry } from "@/domain/day-band";
import { formatNumber, formatWeekdayShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { WeekDay } from "./week";

/** The day's state in the words of the big band, so the strip never contradicts it. */
function stateText({ status, overKcal, budgetKcal }: DayBandGeometry): string {
  if (status === "over") return `${formatNumber(overKcal)} kcal über dem Ziel`;
  if (!budgetKcal) return "ohne Ziel";
  return status === "full" ? "Ziel erreicht" : "unter dem Ziel";
}

export interface WeekStripProps {
  days: WeekDay[];
  /** Highlighted day. */
  selected: string;
  today: string;
  /** Link for today's tile (default `/diary/{today}`). */
  todayHref?: string;
  /** The diary can open days still to come (to plan ahead); elsewhere they are not links. */
  linkFuture?: boolean;
  className?: string;
}

/**
 * The week in the Tagesband grammar: each day is a small upright band that fills towards its
 * target, and runs past the mark when over. Tapping a past day opens it in the diary.
 */
export function WeekStrip({
  days,
  selected,
  today,
  todayHref,
  linkFuture = false,
  className,
}: WeekStripProps) {
  return (
    <nav aria-label="Woche" className={className}>
      <ol className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const isSelected = day.date === selected;
          const isToday = day.date === today;
          const future = day.date > today;
          const geometry = computeDayBand({
            meals: day.logged ? [{ id: day.date, label: "Tag", kcal: day.kcal }] : [],
            targetKcal: day.target,
            minShare: 0.06,
          });
          const label = `${formatWeekdayShort(day.date)} ${Number(day.date.slice(8))}.: ${
            day.logged
              ? `${formatNumber(day.kcal)} kcal, ${stateText(geometry)}`
              : future
                ? "noch nichts geplant"
                : "nichts eingetragen"
          }`;
          const inner = (
            <>
              {isSelected && (
                <motion.span
                  layoutId="week-strip-selected"
                  aria-hidden
                  className="absolute inset-0 rounded-card bg-surface-1 shadow-sm"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <span
                className={cn(
                  "relative text-caption",
                  isSelected ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {formatWeekdayShort(day.date).replace(".", "")}
              </span>
              {/* No track for days still to come: empty means "nothing logged", not "not yet". */}
              {future && !day.logged ? (
                <span aria-hidden className="h-10 w-2.5" />
              ) : (
                <BandTrack geometry={geometry} orientation="vertical" className="h-10 w-2.5" />
              )}
              <span
                className={cn(
                  "relative text-caption tabular",
                  isToday ? "font-bold text-foreground" : "text-muted-foreground",
                )}
              >
                {Number(day.date.slice(8))}
              </span>
            </>
          );
          const cls = "relative flex min-h-11 flex-col items-center gap-1.5 rounded-card py-2";
          return (
            <li key={day.date}>
              {future && !linkFuture ? (
                <span role="img" aria-label={label} className={cls}>
                  {inner}
                </span>
              ) : (
                <Link
                  href={isToday && todayHref ? todayHref : `/diary/${day.date}`}
                  aria-label={label}
                  aria-current={isSelected ? "date" : undefined}
                  className={cn(cls, "focus-ring hover:bg-accent/60")}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
