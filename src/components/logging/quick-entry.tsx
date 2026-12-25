"use client";

import { PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast, undoToast } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { ruledList } from "@/components/ui/tokens";
import { MAX_ITEMS, MAX_TEXT_LENGTH, parseQuickEntry } from "@/domain/quick-entry/parse";
import { formatNumber } from "@/lib/format";
import { isRedirect, NETWORK_ERROR, useAction } from "@/lib/use-action";
import {
  chooseQuickEntryFoodAction,
  logQuickEntryAction,
  resolveQuickEntryAction,
  undoQuickEntryAction,
} from "@/app/(app)/log/quick-entry-actions";

import { DayPreview, type PreviewDay } from "./day-preview";
import { MealPicker, type MealOption } from "./meal-picker";
import { amountToQuantity } from "./portion";
import { lineKcal, lineProblem, QuickEntryLine, withChoice, type ReviewLine } from "./quick-entry-line";
import { takeQuickEntry } from "./quick-entry-stash";

const EXAMPLE = "2 Eier, 80 g Haferflocken und eine Banane";

interface Review {
  lines: ReviewLine[];
  omitted: string[];
  truncated: boolean;
}

export function QuickEntry({
  date,
  initialMealId,
  meals,
  day,
  returnTo,
}: {
  date: string;
  initialMealId: string;
  meals: MealOption[];
  day: PreviewDay;
  returnTo: string;
}) {
  const router = useRouter();
  const formId = useId();
  const [text, setText] = useState("");
  const [mealId, setMealId] = useState(initialMealId);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolving, startResolving] = useTransition();
  const [pendingFood, setPendingFood] = useState<string | null>(null);

  function resolve(input: string) {
    if (!input.trim()) return setError("Schreib zuerst, was du gegessen hast.");
    setError(null);
    startResolving(async () => {
      const result = await resolveQuickEntryAction(input).catch((err: unknown) =>
        isRedirect(err) ? null : { ok: false as const, error: NETWORK_ERROR },
      );
      if (!result) return;
      startResolving(() => {
        if (!result.ok) return setError(result.error.message);
        const { items, omitted, truncated } = result.data;
        setReview({
          omitted,
          truncated,
          lines: items.map((item, key) => {
            const options = item.match ? [item.match, ...item.alternatives] : item.alternatives;
            const line = { key, item, options, choice: null, servingId: null, amount: null, touched: false };
            return item.match ? withChoice(line, item.match) : line;
          }),
        });
      });
    });
  }

  // Text typed on another screen is resolved right away. The ref survives a double effect run.
  const taken = useRef(false);
  const openStashed = useEffectEvent(() => {
    const stashed = takeQuickEntry();
    if (!stashed) return;
    setText(stashed);
    resolve(stashed);
  });
  useEffect(() => {
    if (taken.current) return;
    taken.current = true;
    queueMicrotask(openStashed);
  }, []);

  const update = (key: number, next: (line: ReviewLine) => ReviewLine | null) =>
    setReview((state) =>
      state ? { ...state, lines: state.lines.flatMap((l) => (l.key === key ? (next(l) ?? []) : l)) } : state,
    );

  async function pickFood(line: ReviewLine, foodId: string) {
    setPendingFood(foodId);
    const result = await chooseQuickEntryFoodAction(foodId, line.item.parsed).catch((err: unknown) =>
      isRedirect(err) ? null : { ok: false as const, error: NETWORK_ERROR },
    );
    setPendingFood(null);
    if (!result) return;
    if (!result.ok) return void toast.error(result.error.message);
    update(line.key, (current) => withChoice(current, result.data));
  }

  const log = useAction(logQuickEntryAction, {
    onSuccess: ({ entryIds }) => {
      const count = entryIds.length;
      undoToast(`${count} ${count === 1 ? "Eintrag" : "Einträge"} geloggt.`, {
        onUndo: () =>
          void undoQuickEntryAction(entryIds).then((result) => {
            if (!result.ok) return void toast.error(result.error.message);
            toast.success("Rückgängig gemacht.");
            router.refresh();
          }),
      });
      router.push(returnTo);
      router.refresh();
    },
  });

  const matched = review?.lines.filter((l) => l.choice) ?? [];
  const unmatched = (review?.lines.length ?? 0) - matched.length;
  const loggable = matched.filter((l) => lineProblem(l) === null);
  const toCheck = matched.length - loggable.length;
  const total = loggable.reduce((sum, line) => sum + lineKcal(line), 0);
  const leftOut = [
    unmatched > 0 && `${unmatched} ohne Treffer`,
    toCheck > 0 && `${toCheck} zu prüfen`,
  ].filter(Boolean);

  if (resolving) {
    const count = Math.max(parseQuickEntry(text).phrases.length, 1);
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <p role="status" className="text-body text-muted-foreground">
          Wird erkannt: {text}
        </p>
        {Array.from({ length: Math.min(count, 6) }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }

  if (!review) {
    return (
      <form
        className="flex max-w-content flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          resolve(text);
        }}
      >
        <Textarea
          aria-label="Was hast du gegessen?"
          aria-describedby={`${formId}-hint`}
          placeholder={EXAMPLE}
          rows={4}
          maxLength={MAX_TEXT_LENGTH}
          value={text}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              resolve(text);
            }
          }}
        />
        <p id={`${formId}-hint`} className="text-body-sm text-muted-foreground">
          Trenne mit Komma, „und“ oder einer neuen Zeile. Du prüfst alles, bevor es geloggt wird.
        </p>
        {text.length >= MAX_TEXT_LENGTH && (
          <p role="status" className="text-body-sm font-medium text-over-strong">
            {formatNumber(MAX_TEXT_LENGTH)} Zeichen erreicht. Was darüber hinausgeht, wird nicht übernommen.
          </p>
        )}
        {error && (
          <p role="alert" className="text-body-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" block disabled={!text.trim()}>
          {error && text.trim() ? "Erneut versuchen" : "Erkennen"}
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3 border-y border-border py-2">
        <p className="line-clamp-3 min-w-0 flex-1 self-center text-body-sm wrap-anywhere text-muted-foreground">
          {text}
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={() => setReview(null)}>
          <PenLine aria-hidden /> Ändern
        </Button>
      </div>

      {(review.truncated || review.omitted.length > 0) && (
        <p role="note" className="rounded-card bg-surface-inset p-3 text-body-sm">
          Höchstens {MAX_ITEMS} Lebensmittel auf einmal.
          {review.omitted.length > 0 && ` Nicht übernommen: ${review.omitted.join(", ")}.`}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
          <MealPicker meals={meals} value={mealId} onChange={setMealId} />
          <DayPreview day={day} addedKcal={total} />
        </div>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {review.lines.length === 0 ? (
            <p className="border-y border-border py-5 text-body text-muted-foreground">
              Nichts mehr in der Liste. Ändere den Text, um neu zu beginnen.
            </p>
          ) : (
            <ul aria-label="Erkannte Lebensmittel" className={ruledList}>
              {review.lines.map((line) => (
                <QuickEntryLine
                  key={line.key}
                  line={line}
                  pendingId={pendingFood}
                  onChange={(next) => update(line.key, () => next)}
                  onRemove={() => update(line.key, () => null)}
                  onSearchPick={(foodId) => void pickFood(line, foodId)}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-gutter flex flex-col gap-2 border-t border-border bg-background px-gutter py-3 pb-safe-offset-3 lg:-mx-10 lg:flex-row lg:items-center lg:justify-end lg:gap-6 lg:px-10">
        <p className="flex items-baseline justify-between gap-3 text-body-sm text-muted-foreground">
          <span>
            {leftOut.length > 0
              ? `${leftOut.join(", ")} ${unmatched + toCheck === 1 ? "bleibt" : "bleiben"} weg`
              : "Zusammen"}
          </span>
          <span>
            <span className="text-stat-sm text-foreground tabular">{formatNumber(total)}</span> kcal
          </span>
        </p>
        <Button
          size="lg"
          block
          className="lg:w-64"
          disabled={loggable.length === 0}
          loading={log.isPending}
          onClick={() =>
            void log.execute({
              date,
              mealId,
              items: loggable.map((l) => ({
                foodId: l.choice!.food.id,
                servingId: l.servingId,
                quantity: amountToQuantity(l.servingId, l.amount!),
              })),
            })
          }
        >
          {loggable.length === 0
            ? "Nichts zu loggen"
            : loggable.length === 1
              ? "1 Eintrag loggen"
              : `${loggable.length} Einträge loggen`}
        </Button>
      </div>
    </div>
  );
}
