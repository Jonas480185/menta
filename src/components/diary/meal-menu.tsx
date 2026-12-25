"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { addDays, type IsoDate } from "@/lib/dates";

import { dayInSentence, entryCount, useDiaryOperations, type Slot } from "./operations";
import { TransferSheet, type MealOption } from "./transfer-sheet";

export interface MealMenuProps {
  date: IsoDate;
  today: IsoDate;
  meal: MealOption;
  meals: MealOption[];
  hasEntries: boolean;
  /** False for archived meals: they can be copied from, but receive nothing new. */
  canReceive: boolean;
}

/** Copy a whole meal: pull the same meal from the day before, or send it elsewhere. */
export function MealMenu({ date, today, meal, meals, hasEntries, canReceive }: MealMenuProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const ops = useDiaryOperations();
  const isToday = date === today;
  const next = addDays(date, 1);

  const copyTo = (to: Slot, label: string) =>
    ops.copy({ date, mealId: meal.id }, to, (n) => `${entryCount(n)} kopiert: ${label}`);

  if (!hasEntries && !canReceive) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            variant="ghost"
            label={`Optionen für ${meal.name}`}
            disabled={ops.isPending}
            className="rounded-control text-muted-foreground"
          >
            <MoreHorizontal />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {canReceive && (
            <DropdownMenuItem
              onSelect={() =>
                ops.copy(
                  { date: addDays(date, -1), mealId: meal.id },
                  { date, mealId: meal.id },
                  (n) => `${entryCount(n)} ${isToday ? "von gestern" : "vom Vortag"} übernommen`,
                )
              }
            >
              {isToday ? "Von gestern übernehmen" : "Vom Vortag übernehmen"}
            </DropdownMenuItem>
          )}
          {hasEntries && (
            <>
              {!isToday && next !== today && canReceive && (
                <DropdownMenuItem onSelect={() => copyTo({ date: today, mealId: meal.id }, "heute")}>
                  Auf heute kopieren
                </DropdownMenuItem>
              )}
              {canReceive && (
                <DropdownMenuItem
                  onSelect={() => copyTo({ date: next, mealId: meal.id }, dayInSentence(next, today))}
                >
                  {isToday ? "Auf morgen kopieren" : "Auf den Folgetag kopieren"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setSheetOpen(true)}>
                Auf anderen Tag kopieren
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <TransferSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={`${meal.name} kopieren`}
        submitLabel="Kopieren"
        meals={meals}
        initial={{ date: isToday ? next : today, mealId: meal.id }}
        today={today}
        onSubmit={(to) =>
          copyTo(
            to,
            `${meals.find((m) => m.id === to.mealId)?.name ?? "Mahlzeit"}, ${dayInSentence(to.date, today)}`,
          )
        }
      />
    </>
  );
}
