import { Plus } from "lucide-react";
import Link from "next/link";

import { MacroChips } from "@/components/ui/macro-chips";
import { addButtonClass } from "@/components/ui/tokens";
import { roundToTotal } from "@/domain/day-band";
import { portionText } from "@/domain/diary";
import type { IsoDate } from "@/lib/dates";
import { formatNumber, NBSP } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DayEntry, DayMealGroup } from "@/server/services/nutrition";

import { EntryMenu } from "./entry-menu";
import { MealMenu } from "./meal-menu";
import type { MealOption } from "./transfer-sheet";

/*
 * One set of columns for headings, meals and entries, so figures line up down the whole day.
 * The macro columns appear once the list itself is wide enough, whatever the screen.
 */
const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_3.5rem_2.75rem] items-center gap-x-2 @[38rem]/ledger:grid-cols-[minmax(0,1fr)_repeat(3,4.25rem)_3.75rem_2.75rem] @[38rem]/ledger:gap-x-3";
const WIDE_CELL = "tabular hidden text-right @[38rem]/ledger:block";

const MACROS = [
  { key: "proteinG", label: "Protein", short: "Protein", dot: "bg-protein" },
  { key: "carbsG", label: "Kohlenhydrate", short: "KH", dot: "bg-carbs" },
  { key: "fatG", label: "Fett", short: "Fett", dot: "bg-fat" },
] as const;

export interface MealLedgerProps {
  meals: DayMealGroup[];
  date: IsoDate;
  today: IsoDate;
  /** Right side of the heading, e.g. the shortcut on an empty day. */
  action?: React.ReactNode;
}

/** The day as one list: meals in order, their entries with portion, macros and calories. */
export function MealLedger({ meals, date, today, action }: MealLedgerProps) {
  const options: MealOption[] = meals
    .filter((m) => !m.meal.isArchived)
    .map(({ meal }) => ({ id: meal.id, name: meal.name }));
  const hasEntries = meals.some((m) => m.entries.length > 0);
  // Rounded as in the band, so both show the same number for a meal and the rows add up.
  const mealKcal = roundToTotal(meals.map((m) => m.totals.kcal));

  return (
    <section aria-labelledby="meals-heading" className="@container/ledger min-w-0">
      <div className={cn(COLUMNS, "items-end border-b border-border pb-2")}>
        <h2 id="meals-heading" className="min-w-0 text-heading">
          Mahlzeiten
        </h2>
        {MACROS.map((m) => (
          <span
            key={m.key}
            aria-hidden
            className={cn(
              "hidden items-center justify-end gap-1.5 text-caption text-muted-foreground",
              hasEntries && "@[38rem]/ledger:flex",
            )}
          >
            <span className={cn("size-1.5 rounded-full", m.dot)} />
            {m.short}
          </span>
        ))}
        <span
          aria-hidden
          className="col-start-2 text-right text-caption text-muted-foreground @[38rem]/ledger:col-start-5"
        >
          {hasEntries ? "kcal" : ""}
        </span>
      </div>
      {action && <div className="flex justify-start border-b border-border py-3">{action}</div>}
      {meals.map((group, index) => (
        <Meal
          key={group.meal.id}
          group={group}
          kcal={mealKcal[index]!}
          date={date}
          today={today}
          options={options}
        />
      ))}
    </section>
  );
}

function Meal({
  group: { meal, totals, entries },
  kcal,
  date,
  today,
  options,
}: {
  group: DayMealGroup;
  /** Rounded together with the other meals, as in the band. */
  kcal: number;
  date: IsoDate;
  today: IsoDate;
  options: MealOption[];
}) {
  const filled = entries.length > 0;
  const headingId = `meal-heading-${meal.id}`;
  return (
    <section
      id={`meal-${meal.id}`}
      aria-labelledby={headingId}
      className="group/meal scroll-mt-4 border-b border-border lg:scroll-mt-8"
    >
      <div
        className={cn(
          COLUMNS,
          "min-h-15 rounded-sm transition-colors duration-300 group-data-flash/meal:bg-accent",
          filled && "pt-2",
        )}
      >
        <div className="flex min-w-0 items-center gap-1">
          <h3
            id={headingId}
            data-meal-heading
            tabIndex={-1}
            className="min-w-0 rounded-sm text-heading wrap-anywhere focus-ring"
          >
            {meal.name}
          </h3>
          <MealMenu
            date={date}
            today={today}
            meal={{ id: meal.id, name: meal.name }}
            meals={options}
            hasEntries={filled}
            canReceive={!meal.isArchived}
          />
        </div>
        {MACROS.map((m) => (
          <span key={m.key} className={cn(WIDE_CELL, "text-body-sm text-muted-foreground")}>
            {filled && (
              <>
                <span className="sr-only">{m.label} </span>
                {formatNumber(totals[m.key])}
                {NBSP}g
              </>
            )}
          </span>
        ))}
        <span className="text-right text-headline tabular">
          {filled && (
            <>
              {formatNumber(kcal)}
              <span className="sr-only"> kcal</span>
            </>
          )}
        </span>
        {meal.isArchived ? (
          <span />
        ) : (
          <Link
            href={`/log?date=${date}&meal=${meal.id}`}
            aria-label={`Zu ${meal.name} hinzufügen`}
            className={addButtonClass}
          >
            <Plus className="size-5" strokeWidth={2.25} />
          </Link>
        )}
      </div>
      {filled && (
        <ul className="divide-y divide-border">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} date={date} today={today} options={options} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Entry({
  entry,
  date,
  today,
  options,
}: {
  entry: DayEntry;
  date: IsoDate;
  today: IsoDate;
  options: MealOption[];
}) {
  const href = entry.foodId ? `/log/food/${entry.foodId}?entry=${entry.id}` : null;
  const { proteinG, carbsG, fatG, kcal } = entry.totals;
  const rowClass =
    "col-span-2 grid min-h-16 min-w-0 grid-cols-subgrid items-center rounded-sm py-2.5 @[38rem]/ledger:col-span-5";
  const content = (
    <>
      <span className="min-w-0">
        <span className="block text-body wrap-anywhere hyphens-auto group-hover/entry:underline">
          {entry.foodName}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 text-body-sm text-muted-foreground">
          <span className="wrap-anywhere tabular">{portionText(entry)}</span>
          <MacroChips protein={proteinG} carbs={carbsG} fat={fatG} className="@[38rem]/ledger:hidden" />
        </span>
      </span>
      {MACROS.map((m) => (
        <span key={m.key} className={cn(WIDE_CELL, "text-body-sm text-muted-foreground")}>
          <span className="sr-only">{m.label} </span>
          {formatNumber(entry.totals[m.key])}
          {NBSP}g
        </span>
      ))}
      <span className="text-right text-body font-semibold tabular">
        {formatNumber(kcal)}
        <span className="sr-only"> kcal</span>
      </span>
    </>
  );

  return (
    <li className={COLUMNS}>
      {href ? (
        <Link href={href} className={cn(rowClass, "group/entry focus-ring")}>
          {content}
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
      <EntryMenu
        entry={{ id: entry.id, name: entry.foodName, editHref: href }}
        slot={{ date, mealId: entry.mealId }}
        meals={options}
        today={today}
      />
    </li>
  );
}
