"use client";

import { ArrowLeftRight, CircleAlert, Search, X } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Spinner } from "@/components/ui/spinner";
import { isImplausibleAmount } from "@/domain/quick-entry/serving";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { QuickEntryChoice, QuickEntryItem } from "@/server/services/quick-entry";

import { amountToGrams, namedServings, quantityToAmount } from "./portion";
import { useFoodSearch } from "./use-food-search";

/** One typed item with what the user decided about it. */
export interface ReviewLine {
  key: number;
  item: QuickEntryItem;
  /** Every food offered so far, so that a swap can be taken back. */
  options: QuickEntryChoice[];
  choice: QuickEntryChoice | null;
  servingId: string | null;
  amount: number | null;
  /** The amount was typed here, so the parser's guesses about it no longer apply. */
  touched: boolean;
}

const RESULT_LIMIT = 5;
const FOOD_NOTES = ["Variante angenommen", "Ähnlichster Treffer"];

export function withChoice(line: ReviewLine, choice: QuickEntryChoice): ReviewLine {
  const servingId = namedServings(choice.servings).some((s) => s.id === choice.servingId)
    ? choice.servingId
    : null;
  return {
    ...line,
    choice,
    options: line.options.some((o) => o.food.id === choice.food.id)
      ? line.options
      : [...line.options, choice],
    servingId,
    // A typed zero leaves the field empty: any number here would be made up.
    amount: choice.needsAmount ? null : servingId ? choice.quantity : Math.round(choice.grams * 10) / 10,
    touched: false,
  };
}

export function lineGrams(line: ReviewLine): number {
  return amountToGrams(line.choice?.servings.find((s) => s.id === line.servingId) ?? null, line.amount);
}

export function lineKcal(line: ReviewLine): number {
  return line.choice ? (line.choice.food.per100.kcal * lineGrams(line)) / 100 : 0;
}

/** Why a matched line is left out of logging until its amount is corrected, or null. */
export function lineProblem(line: ReviewLine): string | null {
  if (line.amount === null || line.amount <= 0) return "Menge fehlt. Wird so nicht geloggt.";
  if (isImplausibleAmount(lineGrams(line), lineKcal(line))) {
    return `Ungewöhnlich große Menge (${formatNumber(lineGrams(line))} ${line.choice?.food.basis ?? "g"}). Bitte prüfen, so wird das nicht geloggt.`;
  }
  return null;
}

/** Pick a different food: the close matches first, then the normal food search. */
function FoodSwap({
  line,
  onSelect,
  onSearchPick,
  pendingId,
}: {
  line: ReviewLine;
  onSelect: (choice: QuickEntryChoice) => void;
  onSearchPick: (foodId: string) => void;
  pendingId: string | null;
}) {
  const [query, setQuery] = useState(line.choice ? "" : line.item.name);
  const search = useFoodSearch(query);
  const others = line.options.filter((o) => o.food.id !== line.choice?.food.id);
  // What is already listed above does not need to show up a second time.
  const results = search.items
    .filter((f) => !line.options.some((o) => o.food.id === f.id))
    .slice(0, RESULT_LIMIT);
  const row =
    "focus-ring flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-sm py-1.5 text-left hover:bg-accent disabled:cursor-default disabled:opacity-50";

  return (
    <div className="flex flex-col gap-3 rounded-card bg-surface-inset p-3">
      {others.length > 0 && (
        <ul aria-label="Ähnliche Treffer" className="divide-y divide-border">
          {others.map((option) => (
            <li key={option.food.id}>
              <button type="button" className={cn(row, "px-2")} onClick={() => onSelect(option)}>
                <span className="min-w-0 flex-1 text-body-sm wrap-anywhere">
                  <span className="font-medium">{option.food.name}</span>
                  {option.food.brandName && (
                    <span className="text-muted-foreground"> · {option.food.brandName}</span>
                  )}
                </span>
                <span className="shrink-0 text-body-sm text-muted-foreground tabular">
                  {formatNumber(option.nutrients.kcal)} kcal
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        type="search"
        aria-label={`Lebensmittel für „${line.item.raw}“ suchen`}
        placeholder="Anderes suchen"
        leadingIcon={<Search />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Opening the panel is the request to type.
        autoFocus={!line.choice && others.length === 0}
      />
      {search.status === "loading" && (
        <p role="status" className="flex items-center gap-2 px-2 text-body-sm text-muted-foreground">
          <Spinner /> Suche läuft …
        </p>
      )}
      {search.status === "error" && (
        <p role="alert" className="flex flex-wrap items-center gap-2 px-2 text-body-sm">
          Suche fehlgeschlagen.
          <Button type="button" variant="ghost" size="sm" onClick={search.retry}>
            Erneut versuchen
          </Button>
        </p>
      )}
      {search.status === "done" && search.items.length === 0 && (
        <p className="px-2 text-body-sm text-muted-foreground">Nichts gefunden.</p>
      )}
      {search.status !== "idle" && results.length > 0 && (
        <ul aria-label="Suchergebnisse" className="divide-y divide-border">
          {results.map((food) => (
            <li key={food.id}>
              <button
                type="button"
                className={cn(row, "px-2")}
                disabled={pendingId !== null}
                onClick={() => onSearchPick(food.id)}
              >
                <span className="min-w-0 flex-1 text-body-sm wrap-anywhere">
                  <span className="font-medium">{food.name}</span>
                  {food.brandName && <span className="text-muted-foreground"> · {food.brandName}</span>}
                </span>
                <span className="shrink-0 text-body-sm text-muted-foreground tabular">
                  {pendingId === food.id ? (
                    <Spinner />
                  ) : (
                    `${formatNumber(food.per100.kcal)} kcal je 100 ${food.basis}`
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function QuickEntryLine({
  line,
  onChange,
  onRemove,
  onSearchPick,
  pendingId,
}: {
  line: ReviewLine;
  onChange: (next: ReviewLine) => void;
  onRemove: () => void;
  onSearchPick: (foodId: string) => void;
  pendingId: string | null;
}) {
  const [swapping, setSwapping] = useState(false);
  const panelId = useId();
  const { choice, item, servingId, amount } = line;

  const select = (next: QuickEntryChoice) => {
    onChange(withChoice(line, next));
    setSwapping(false);
  };
  const searchPick = (foodId: string) => {
    onSearchPick(foodId);
    setSwapping(false);
  };

  const remove = (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`${choice?.food.name ?? item.raw} entfernen`}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-muted-foreground focus-ring hover:bg-accent hover:text-foreground"
    >
      <X aria-hidden className="size-4" />
    </button>
  );

  if (!choice) {
    return (
      <li className="flex flex-col gap-2 py-3">
        <div className="flex items-start gap-3">
          <CircleAlert aria-hidden className="mt-3 size-5 shrink-0 text-warning" />
          <div className="min-w-0 flex-1 py-1">
            <p className="text-headline wrap-anywhere">{item.raw}</p>
            <p className="text-body-sm text-muted-foreground">Nicht erkannt. Wird nicht geloggt.</p>
          </div>
          {remove}
        </div>
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          aria-expanded={swapping}
          aria-controls={panelId}
          onClick={() => setSwapping((v) => !v)}
        >
          <Search aria-hidden /> Selbst suchen
        </Button>
        <div id={panelId}>
          {swapping && (
            <FoodSwap line={line} onSelect={select} onSearchPick={searchPick} pendingId={pendingId} />
          )}
        </div>
      </li>
    );
  }

  const servings = namedServings(choice.servings);
  const problem = lineProblem(line);
  // Repeating the typed words only helps when they differ from the food found for them.
  const echo = item.raw.trim().toLowerCase() !== choice.food.name.toLowerCase();
  const notes = line.touched
    ? choice.assumptions.filter((a) => FOOD_NOTES.some((p) => a.startsWith(p)))
    : choice.assumptions;

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-headline wrap-anywhere">{choice.food.name}</p>
          <p className="text-body-sm wrap-anywhere text-muted-foreground">
            {[choice.food.brandName, echo && `aus „${item.raw}“`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <p className="shrink-0 text-body-sm text-muted-foreground tabular">
          <span className="text-headline text-foreground">{formatNumber(lineKcal(line))}</span> kcal
        </p>
        <span className="-my-2.5 -mr-3 flex">{remove}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <NumberInput
          aria-label={`Menge für ${choice.food.name}`}
          value={amount}
          onValueChange={(value) =>
            onChange({ ...line, amount: value, touched: line.touched || value !== amount })
          }
          min={0.01}
          max={10000}
          step={servingId ? 0.5 : 10}
          decimals={2}
          wrapperClassName="w-20"
          className="w-20"
          showRangeError={false}
        />
        <select
          aria-label={`Einheit für ${choice.food.name}`}
          value={servingId ?? ""}
          onChange={(e) => {
            const next = e.target.value || null;
            const grams = lineGrams(line);
            onChange({
              ...line,
              servingId: next,
              amount: next ? 1 : quantityToAmount(null, grams / 100) || 100,
              touched: true,
            });
          }}
          className="h-11 min-w-0 flex-1 rounded-control border border-input bg-card px-3 text-body focus-ring"
        >
          <option value="">{choice.food.basis === "g" ? "Gramm" : "Milliliter"}</option>
          {servings.map((s) => (
            <option key={s.id} value={s.id}>
              × {s.label}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`${choice.food.name} tauschen`}
          aria-expanded={swapping}
          aria-controls={panelId}
          onClick={() => setSwapping((v) => !v)}
        >
          <ArrowLeftRight aria-hidden />
        </Button>
      </div>

      {problem && (
        <p role="status" className="text-body-sm font-medium text-over-strong">
          {problem}
        </p>
      )}

      {notes.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-caption text-muted-foreground">
          {choice.confidence === "low" && <li className="font-semibold text-warning">Bitte prüfen</li>}
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <div id={panelId}>
        {swapping && (
          <FoodSwap line={line} onSelect={select} onSearchPick={searchPick} pendingId={pendingId} />
        )}
      </div>
    </li>
  );
}
