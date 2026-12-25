"use client";

import { useId, useState } from "react";

import { AdaptiveSheet } from "@/components/ui/adaptive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { addDays, isIsoDate, type IsoDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

import type { Slot } from "./operations";

export interface MealOption {
  id: string;
  name: string;
}

export interface TransferSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  meals: MealOption[];
  initial: Slot;
  today: IsoDate;
  /** Moving to where the entry already is makes no sense; copying there duplicates. */
  requireChange?: boolean;
  onSubmit: (to: Slot) => void;
}

/** Where to: a day and a meal. Used for moving and copying. */
export function TransferSheet({ open, onOpenChange, title, ...props }: TransferSheetProps) {
  return (
    <AdaptiveSheet open={open} onOpenChange={onOpenChange} title={title}>
      {open && <TransferForm {...props} onOpenChange={onOpenChange} />}
    </AdaptiveSheet>
  );
}

function TransferForm({
  submitLabel,
  meals,
  initial,
  today,
  requireChange,
  onSubmit,
  onOpenChange,
}: Omit<TransferSheetProps, "open" | "title">) {
  const id = useId();
  const [date, setDate] = useState<string>(initial.date);
  // An archived meal cannot receive entries, so fall back to the first one that can.
  const [mealId, setMealId] = useState(
    meals.some((m) => m.id === initial.mealId) ? initial.mealId : (meals[0]?.id ?? ""),
  );
  const valid = isIsoDate(date) && mealId !== "";
  const unchanged = date === initial.date && mealId === initial.mealId;
  const quick = [
    { date: addDays(today, -1), label: "Gestern" },
    { date: today, label: "Heute" },
    { date: addDays(today, 1), label: "Morgen" },
  ];

  return (
    <form
      className="flex flex-col gap-5 pb-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || (requireChange && unchanged)) return;
        onOpenChange(false);
        onSubmit({ date, mealId });
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-sm font-medium text-foreground">Tag</legend>
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => (
            <Button
              key={q.date}
              type="button"
              variant="secondary"
              aria-pressed={date === q.date}
              className={cn(date === q.date && "bg-foreground text-background hover:bg-foreground")}
              onClick={() => setDate(q.date)}
            >
              {q.label}
            </Button>
          ))}
        </div>
        <Label htmlFor={`${id}-date`} className="sr-only">
          Datum
        </Label>
        <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-body-sm font-medium text-foreground">Mahlzeit</legend>
        <RadioGroup value={mealId} onValueChange={setMealId} className="gap-0 divide-y divide-border">
          {meals.map((meal) => (
            <Label
              key={meal.id}
              htmlFor={`${id}-${meal.id}`}
              className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-body font-normal wrap-anywhere"
            >
              <RadioGroupItem id={`${id}-${meal.id}`} value={meal.id} />
              {meal.name}
            </Label>
          ))}
        </RadioGroup>
      </fieldset>

      <Button type="submit" block size="lg" disabled={!valid || (requireChange && unchanged)}>
        {submitLabel}
      </Button>
    </form>
  );
}
