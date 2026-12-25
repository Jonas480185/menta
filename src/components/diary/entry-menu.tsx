"use client";

import { ArrowRightLeft, Copy, CopyPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import type { IsoDate } from "@/lib/dates";

import { dayInSentence, useDiaryOperations, type Slot } from "./operations";
import { TransferSheet, type MealOption } from "./transfer-sheet";

export interface EntryMenuProps {
  entry: { id: string; name: string; /** null once the food is gone. */ editHref: string | null };
  slot: Slot;
  meals: MealOption[];
  today: IsoDate;
}

export function EntryMenu({ entry, slot, meals, today }: EntryMenuProps) {
  const [sheet, setSheet] = useState<"move" | "copy" | null>(null);
  const ops = useDiaryOperations();
  const where = (to: Slot) =>
    `${meals.find((m) => m.id === to.mealId)?.name ?? "Mahlzeit"}, ${dayInSentence(to.date, today)}`;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            variant="ghost"
            label={`Aktionen für ${entry.name}`}
            disabled={ops.isPending}
            className="rounded-control text-muted-foreground"
          >
            <MoreHorizontal />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {entry.editHref && (
            <DropdownMenuItem asChild>
              <Link href={entry.editHref}>
                <Pencil /> Bearbeiten
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() =>
              ops.copy({ date: slot.date, entryId: entry.id }, slot, () => `${entry.name} dupliziert`)
            }
          >
            <CopyPlus /> Duplizieren
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setSheet("move")}>
            <ArrowRightLeft /> Verschieben
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setSheet("copy")}>
            <Copy /> Kopieren
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => ops.remove(entry.id, entry.name)}>
            <Trash2 /> Löschen
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <TransferSheet
        open={sheet === "move"}
        onOpenChange={(open) => setSheet(open ? "move" : null)}
        title={`${entry.name} verschieben`}
        submitLabel="Verschieben"
        meals={meals}
        initial={slot}
        today={today}
        requireChange
        onSubmit={(to) => ops.move(entry.id, entry.name, slot, to, where(to))}
      />
      <TransferSheet
        open={sheet === "copy"}
        onOpenChange={(open) => setSheet(open ? "copy" : null)}
        title={`${entry.name} kopieren`}
        submitLabel="Kopieren"
        meals={meals}
        initial={{ date: slot.date === today ? slot.date : today, mealId: slot.mealId }}
        today={today}
        onSubmit={(to) =>
          ops.copy({ date: slot.date, entryId: entry.id }, to, () => `${entry.name} kopiert: ${where(to)}`)
        }
      />
    </>
  );
}
