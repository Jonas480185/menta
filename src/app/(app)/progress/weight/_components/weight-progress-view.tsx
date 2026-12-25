"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { Milo } from "@/components/mascot/milo";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Label } from "@/components/ui/label";
import { ListGroup, ListItem } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { Switch } from "@/components/ui/switch";
import {
  formatMonthYear,
  formatWeightDelta,
  MIN_ENTRIES_FOR_TREND,
  projectionText,
  trendMessage,
} from "@/components/weight/copy";
import { LogWeightSheet, type EditableWeightEntry } from "@/components/weight/log-weight-sheet";
import { WeightTrendChart } from "@/components/weight/weight-trend-chart";
import { slicePoints, WEIGHT_RANGES, type WeightRange } from "@/domain/weight";
import { addDays, type IsoDate } from "@/lib/dates";
import {
  formatDateLong,
  formatDateShort,
  formatNumber,
  formatPercent,
  formatRelativeDay,
  formatWeightKg,
} from "@/lib/format";
import { useAction } from "@/lib/use-action";
import type { WeightEntry, WeightTrend } from "@/server/services/weight";

import { deleteWeightAction, logWeightAction } from "../actions";

const PAGE_SIZE = 14;

export interface WeightProgressViewProps {
  trend: WeightTrend;
  /** All entries, oldest first. */
  entries: WeightEntry[];
  today: IsoDate;
}

export function WeightProgressView({ trend, entries, today }: WeightProgressViewProps) {
  const [range, setRange] = useState<WeightRange>(() =>
    trend.firstEntryDate && trend.firstEntryDate < addDays(today, -45) ? "3m" : "30d",
  );
  const [showAverage, setShowAverage] = useState(false);
  const [editing, setEditing] = useState<EditableWeightEntry | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const startEdit = (entry: EditableWeightEntry) => {
    setEditing(entry);
    setEditOpen(true);
  };

  const [deletedDates, removeOptimistic] = useOptimistic<IsoDate[], IsoDate>([], (state, date) => [
    ...state,
    date,
  ]);
  const [, startTransition] = useTransition();

  const visibleEntries = useMemo(
    () => entries.filter((e) => !deletedDates.includes(e.date)),
    [entries, deletedDates],
  );
  const existing = useMemo(() => {
    const map: Record<IsoDate, number> = {};
    for (const e of visibleEntries) map[e.date] = e.weightKg;
    return map;
  }, [visibleEntries]);
  const latest = visibleEntries.at(-1) ?? null;

  const restore = useAction(logWeightAction, { successMessage: "Eintrag wiederhergestellt." });
  const remove = useAction(deleteWeightAction, {
    onSuccess: (deleted) => {
      toast("Eintrag gelöscht.", {
        action: {
          label: "Rückgängig",
          onClick: () =>
            void restore.execute({
              date: deleted.date,
              weightKg: deleted.weightKg,
              bodyFatPct: deleted.bodyFatPct,
              note: deleted.note,
            }),
        },
      });
    },
  });
  const onDelete = (date: IsoDate) =>
    startTransition(async () => {
      removeOptimistic(date);
      await remove.execute(date);
    });

  const logButton = (
    <LogWeightSheet
      today={today}
      lastWeightKg={latest?.weightKg ?? null}
      existing={existing}
      trigger={
        <Button size="sm">
          <Plus aria-hidden="true" />
          Eintragen
        </Button>
      }
    />
  );

  const header = (
    <PageHeader
      title="Gewicht"
      back={{ href: "/progress", label: "Fortschritt" }}
      actions={visibleEntries.length > 0 ? logButton : undefined}
    />
  );

  if (visibleEntries.length === 0) {
    return (
      <div className="flex flex-col">
        {header}
        <div className="border-y border-border">
          <EmptyState
            illustration={<Milo mood="encouraging" size={88} />}
            title="Noch kein Gewicht eingetragen."
            description="Ein Eintrag pro Woche reicht für einen ersten Trend."
            action={
              <LogWeightSheet
                today={today}
                trigger={
                  <Button>
                    <Plus aria-hidden="true" />
                    Gewicht eintragen
                  </Button>
                }
              />
            }
          />
        </div>
      </div>
    );
  }

  const hasTrend = trend.entryCount >= MIN_ENTRIES_FOR_TREND && trend.trendCurrent !== null;
  const heroValue = hasTrend ? trend.trendCurrent : (latest?.weightKg ?? null);
  const message = trendMessage({ entryCount: trend.entryCount, change7d: trend.change7d, goal: trend.goal });
  const changes = hasTrend
    ? [
        { label: "7 Tage", value: trend.change7d, approx: "" },
        { label: "30 Tage", value: trend.change30d, approx: "" },
        { label: "Pro Woche", value: trend.weeklyRate, approx: "≈ " },
      ].filter((c): c is { label: string; value: number; approx: string } => c.value !== null)
    : [];

  return (
    <div className="flex flex-col">
      {header}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-section">
          {/* The smoothed trend weight leads, not the last reading. */}
          <section aria-labelledby="weight-hero-label" className="flex flex-col gap-2">
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="numeric text-hero text-foreground lg:text-hero-lg">
                {formatNumber(heroValue, { minFractionDigits: 1, maxFractionDigits: 1 })}
              </span>
              <span id="weight-hero-label" className="text-body font-medium text-muted-foreground">
                kg {hasTrend ? "Trendgewicht" : "bei der letzten Messung"}
              </span>
            </p>
            {changes.length > 0 && (
              <dl className="grid max-w-sm grid-cols-3 gap-3 border-y border-border py-2">
                {changes.map((c) => (
                  <div key={c.label}>
                    <dt className="text-caption text-muted-foreground">{c.label}</dt>
                    <dd className="text-body font-semibold whitespace-nowrap tabular">
                      {c.approx}
                      {formatWeightDelta(c.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="max-w-[65ch] text-body text-pretty text-muted-foreground">{message}</p>
            {latest && hasTrend && (
              <p className="text-caption text-muted-foreground tabular">
                Letzte Messung: {formatWeightKg(latest.weightKg)} · {formatRelativeDay(latest.date, today)}
              </p>
            )}
          </section>

          {/* Fewer readings than a trend needs make no curve worth reading. */}
          {hasTrend && (
            <Section title="Verlauf">
              <div className="flex flex-col gap-4">
                <SegmentedControl
                  aria-label="Zeitraum"
                  options={WEIGHT_RANGES.map((r) => ({
                    value: r.value,
                    label: r.label,
                    ariaLabel: r.ariaLabel,
                  }))}
                  value={range}
                  onValueChange={setRange}
                  size="sm"
                  block
                />
                <RangeChart
                  points={trend.points}
                  range={range}
                  today={today}
                  goalKg={trend.goal?.targetKg ?? null}
                  showAverage={showAverage}
                />
                <div className="flex min-h-11 items-center justify-between gap-3 border-t border-border pt-1">
                  <Label htmlFor="weight-show-avg" className="font-normal text-muted-foreground">
                    7-Tage-Durchschnitt anzeigen
                  </Label>
                  <Switch id="weight-show-avg" checked={showAverage} onCheckedChange={setShowAverage} />
                </div>
              </div>
            </Section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-section">
          {trend.goal ? <Goal goal={trend.goal} showProgress={hasTrend} /> : null}
          <Section title="Einträge">
            <EntryList entries={visibleEntries} today={today} onEdit={startEdit} onDelete={onDelete} />
          </Section>
        </div>
      </div>

      <LogWeightSheet
        today={today}
        entry={editing}
        lastWeightKg={latest?.weightKg ?? null}
        open={editOpen && editing !== null}
        onOpenChange={setEditOpen}
      />
    </div>
  );
}

/** Start to goal as one band: how much of the way is done, both ends named. */
function Goal({ goal, showProgress }: { goal: NonNullable<WeightTrend["goal"]>; showProgress: boolean }) {
  const { progress } = goal;
  const pct = !showProgress || progress.fraction === null ? null : Math.round(progress.fraction * 100);
  return (
    <Section title="Ziel">
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        {pct !== null && (
          <>
            <div
              role="progressbar"
              aria-label="Fortschritt zum Zielgewicht"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-valuetext={formatPercent(progress.fraction)}
              className="h-7"
            >
              <div className="h-full overflow-hidden rounded-control bg-band-free">
                <div
                  className="h-full bg-weight transition-[width] duration-300 ease-emphasized motion-reduce:transition-none"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between gap-3 text-caption text-muted-foreground tabular">
              <span>Start {formatWeightKg(goal.startKg)}</span>
              <span className="font-semibold text-foreground">
                {formatPercent(progress.fraction)} geschafft
              </span>
              <span>Ziel {formatWeightKg(goal.targetKg)}</span>
            </div>
          </>
        )}
        <p className="text-body-sm text-muted-foreground">
          {pct === null && `Ziel ${formatWeightKg(goal.targetKg)}. `}
          {projectionText(goal.targetKg, showProgress ? goal.projectedDate : null, progress)}
        </p>
      </div>
    </Section>
  );
}

function RangeChart({
  points,
  range,
  today,
  goalKg,
  showAverage,
}: {
  points: WeightTrend["points"];
  range: WeightRange;
  today: IsoDate;
  goalKg: number | null;
  showAverage: boolean;
}) {
  const wide = useMediaQuery("(min-width: 64rem)");
  const visible = useMemo(() => slicePoints(points, range, today), [points, range, today]);
  const measured = visible.filter((p) => p.weightKg !== null).length;
  const trendValues = visible.filter((p) => p.trend !== null);
  const change = trendValues.length > 1 ? trendValues.at(-1)!.trend! - trendValues[0].trend! : null;

  if (measured === 0 && trendValues.length === 0) {
    return (
      <p className="py-10 text-center text-body-sm text-muted-foreground">
        Keine Messungen in diesem Zeitraum.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="flex justify-between gap-3 text-caption text-muted-foreground tabular">
        <span>
          {formatDateShort(visible[0]!.date, { withYear: true })} bis{" "}
          {formatDateShort(visible.at(-1)!.date, { withYear: true })}
        </span>
      </p>
      <WeightTrendChart
        height={wide ? 340 : 240}
        key={range}
        points={visible}
        range={range}
        goalKg={goalKg}
        showAverage={showAverage}
        className="motion-safe:animate-fade-in"
      />
      <p className="text-body-sm text-muted-foreground tabular">
        {change !== null ? `Trend im Zeitraum: ${formatWeightDelta(change)} · ` : ""}
        {measured} {measured === 1 ? "Messung" : "Messungen"}
      </p>
    </div>
  );
}

function EntryList({
  entries,
  today,
  onEdit,
  onDelete,
}: {
  entries: WeightEntry[];
  today: IsoDate;
  onEdit: (entry: WeightEntry) => void;
  onDelete: (date: IsoDate) => void;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const newestFirst = useMemo(() => [...entries].reverse(), [entries]);
  const shown = newestFirst.slice(0, limit);
  const groups = useMemo(() => {
    const out: { month: string; items: WeightEntry[] }[] = [];
    for (const e of shown) {
      const month = formatMonthYear(e.date);
      const last = out.at(-1);
      if (last && last.month === month) last.items.push(e);
      else out.push({ month, items: [e] });
    }
    return out;
  }, [shown]);

  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => (
        <ListGroup key={g.month} title={g.month} variant="plain">
          {g.items.map((e) => {
            const details = [
              e.bodyFatPct !== null
                ? `Körperfett ${formatNumber(e.bodyFatPct, { maxFractionDigits: 1 })} %`
                : null,
              e.note,
            ].filter(Boolean);
            return (
              <ListItem
                key={e.date}
                title={formatRelativeDay(e.date, today)}
                description={details.length > 0 ? details.join(" · ") : undefined}
                trailing={
                  <span className="inline-flex items-center gap-2 text-body font-medium text-foreground">
                    {formatWeightKg(e.weightKg)}
                    <Pencil className="size-4 text-muted-foreground" aria-hidden="true" />
                  </span>
                }
                chevron={false}
                onClick={() => onEdit(e)}
                action={
                  <IconButton
                    label={`Eintrag vom ${formatDateLong(e.date, { weekday: false })} löschen`}
                    size="sm"
                    className="text-muted-foreground"
                    onClick={() => onDelete(e.date)}
                  >
                    <Trash2 />
                  </IconButton>
                }
              />
            );
          })}
        </ListGroup>
      ))}
      {newestFirst.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
          Ältere Einträge anzeigen
        </Button>
      )}
    </div>
  );
}
