"use client";

import { Copy, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MacroMeters } from "@/components/day-band";
import { Button } from "@/components/ui/button";
import { toast, undoToast } from "@/components/ui/sonner";
import { isImplausibleAmount } from "@/domain/quick-entry/serving";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import {
  addEntryAction,
  deleteEntryAction,
  duplicateEntryAction,
  restoreEntryAction,
  toggleFavoriteAction,
  updateEntryAction,
} from "@/app/(app)/log/actions";

import { DayPreview, type PreviewDay } from "./day-preview";
import { MealPicker, type MealOption } from "./meal-picker";
import { amountToGrams, amountToQuantity, namedServings, quantityToAmount } from "./portion";
import { PortionPicker } from "./portion-picker";
import { toastLogged } from "./quick-add";

export interface LogFoodFormProps {
  food: {
    id: string;
    name: string;
    brandName: string | null;
    basis: "g" | "ml";
    per100: {
      kcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      fiberG: number | null;
      sugarG: number | null;
    };
    servings: { id: string; label: string; grams: number; isDefault?: boolean }[];
    isFavorite: boolean;
    source: string;
  };
  meals: MealOption[];
  date: string;
  /** `quantity` as stored: a count of the serving, or a multiple of 100 g/ml without one. */
  initial: { mealId: string; servingId: string | null; quantity: number };
  /** Set when editing an existing entry. */
  entryId?: string;
  targets: { calories: number; proteinG: number; carbsG: number; fatG: number } | null;
  /** The day without the entry being edited. */
  day: PreviewDay;
  returnTo: string;
}

export function LogFoodForm({
  food,
  meals,
  date,
  initial,
  entryId,
  targets,
  day,
  returnTo,
}: LogFoodFormProps) {
  const router = useRouter();
  const servings = namedServings(food.servings);
  const [initialPortion] = useState<{ servingId: string | null; amount: number | null }>(() => {
    if (servings.some((s) => s.id === initial.servingId))
      return { servingId: initial.servingId, amount: initial.quantity };
    // A stored "100 g" serving is shown as plain grams.
    const stored = food.servings.find((s) => s.id === initial.servingId);
    const quantity = stored ? (initial.quantity * stored.grams) / 100 : initial.quantity;
    return { servingId: null, amount: quantityToAmount(null, quantity) };
  });
  const [portion, setPortion] = useState(initialPortion);
  const [mealId, setMealId] = useState(initial.mealId);
  const [favorite, setFavorite] = useState(food.isFavorite);

  const { servingId, amount } = portion;
  const serving = servings.find((s) => s.id === servingId) ?? null;
  const grams = amountToGrams(serving, amount);
  const factor = grams / 100;
  const n = {
    kcal: food.per100.kcal * factor,
    proteinG: food.per100.proteinG * factor,
    carbsG: food.per100.carbsG * factor,
    fatG: food.per100.fatG * factor,
  };

  const done = () => {
    router.push(returnTo);
    router.refresh();
  };
  const add = useAction(addEntryAction, {
    onSuccess: (entry) => {
      toastLogged(food.name, n.kcal, entry.id);
      done();
    },
  });
  const update = useAction(updateEntryAction, {
    onSuccess: () => {
      toast.success("Eintrag aktualisiert.");
      done();
    },
  });
  const remove = useAction(deleteEntryAction, {
    onSuccess: (row) => {
      undoToast("Eintrag gelöscht.", {
        onUndo: () => void restoreEntryAction(row).then(() => router.refresh()),
      });
      done();
    },
  });
  const duplicate = useAction(duplicateEntryAction, {
    onSuccess: () => {
      toast.success("Eintrag dupliziert.");
      done();
    },
  });
  const fav = useAction(toggleFavoriteAction, { onSuccess: (v) => setFavorite(v) });

  const implausible = isImplausibleAmount(grams, n.kcal);
  const valid = amount != null && amount > 0 && amount <= 10_000 && !implausible;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    const portionInput = { servingId, quantity: amountToQuantity(servingId, amount) };
    if (!entryId) return void add.execute({ date, mealId, ...portionInput, foodId: food.id });
    // Only what was changed here: this tab may be older than what another one has saved since.
    const portionChanged = servingId !== initialPortion.servingId || amount !== initialPortion.amount;
    void update.execute(entryId, {
      ...(mealId !== initial.mealId && { mealId }),
      ...(portionChanged && portionInput),
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-section">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* A very long product name steps down so that the amount stays on the first screen. */}
          <h1
            className={cn("break-words hyphens-auto", food.name.length > 48 ? "text-heading" : "text-title")}
          >
            {food.name}
          </h1>
          {food.brandName && <p className="text-body break-words text-muted-foreground">{food.brandName}</p>}
          {food.source === "off" && (
            <p className="mt-1 text-caption text-muted-foreground">Quelle: Open Food Facts</p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-pressed={favorite}
          aria-label={favorite ? "Aus Favoriten entfernen" : "Zu Favoriten hinzufügen"}
          onClick={() => fav.execute(food.id)}
        >
          <Star className={cn(favorite && "fill-kcal text-kcal")} />
        </Button>
      </div>

      <div className="grid gap-section lg:grid-cols-2 lg:items-start lg:gap-x-12">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <div className="flex min-w-0 flex-col gap-4">
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="numeric text-hero">{formatNumber(n.kcal)}</span>
              <span className="text-body font-medium text-muted-foreground">
                kcal in {formatNumber(grams, { maxFractionDigits: 1 })} {food.basis}
              </span>
            </p>
            {targets ? (
              <MacroMeters values={n} targets={targets} />
            ) : (
              <dl className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["Protein", n.proteinG],
                    ["Kohlenhydrate", n.carbsG],
                    ["Fett", n.fatG],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-caption text-muted-foreground">{label}</dt>
                    <dd className="text-headline tabular">
                      {formatNumber(value, { maxFractionDigits: 1 })} g
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          {/* On phones the portion comes first: it is what changes the preview. */}
          <DayPreview day={day} addedKcal={n.kcal} className="max-lg:order-last" />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="portion-heading" className="flex flex-col gap-3">
            <h2 id="portion-heading" className="text-heading">
              Portion
            </h2>
            <PortionPicker
              servings={servings}
              basis={food.basis}
              servingId={servingId}
              amount={amount}
              onChange={setPortion}
            />
            {implausible && (
              <p role="status" className="text-body-sm font-medium text-over-strong">
                Ungewöhnlich große Menge ({formatNumber(grams)} {food.basis}). Bitte prüfen.
              </p>
            )}
          </section>
          <section aria-labelledby="meal-heading" className="flex flex-col gap-3">
            <h2 id="meal-heading" className="text-heading">
              Mahlzeit
            </h2>
            <MealPicker meals={meals} value={mealId} onChange={setMealId} />
          </section>
          {entryId && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="secondary"
                block
                onClick={() => duplicate.execute(entryId)}
                loading={duplicate.isPending}
              >
                <Copy /> Duplizieren
              </Button>
              <Button
                type="button"
                variant="secondary"
                block
                onClick={() => remove.execute(entryId)}
                loading={remove.isPending}
              >
                <Trash2 /> Löschen
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Stays in reach however many portions and meals there are. */}
      <div className="sticky bottom-0 -mx-gutter border-t border-border bg-background px-gutter py-3 pb-safe-offset-3 lg:static lg:mx-0 lg:ml-auto lg:w-[calc(50%-1.5rem)] lg:border-0 lg:p-0">
        <Button type="submit" block size="lg" disabled={!valid} loading={add.isPending || update.isPending}>
          {entryId ? "Speichern" : `Hinzufügen · ${formatNumber(n.kcal)} kcal`}
        </Button>
      </div>
    </form>
  );
}
