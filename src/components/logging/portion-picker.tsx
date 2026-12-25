"use client";

import { useRef } from "react";

import { NumberInput } from "@/components/ui/number-input";
import { cn } from "@/lib/utils";

import { amountToGrams, servingUnit, type Serving } from "./portion";

/** Which portion, and how many of it. */
export function PortionPicker({
  servings,
  basis,
  servingId,
  amount,
  onChange,
}: {
  servings: Serving[];
  basis: "g" | "ml";
  servingId: string | null;
  amount: number | null;
  onChange: (next: { servingId: string | null; amount: number | null }) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const serving = servings.find((s) => s.id === servingId) ?? null;
  const options: { id: string | null; label: string }[] = [
    { id: null, label: basis === "g" ? "Gramm" : "Milliliter" },
    ...servings,
  ];

  function choose(id: string | null) {
    if (id === servingId) return;
    // Switching to grams keeps the same food on the plate; switching to a portion starts at one.
    const grams = amountToGrams(serving, amount);
    onChange({ servingId: id, amount: id ? 1 : Math.round(grams * 10) / 10 || 100 });
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    refs.current[next]?.focus();
    choose(options[next].id);
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Portion" className="flex flex-wrap gap-2">
        {options.map((option, index) => (
          <button
            key={option.id ?? "base"}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={servingId === option.id}
            tabIndex={servingId === option.id ? 0 : -1}
            onClick={() => choose(option.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "min-h-11 max-w-full cursor-pointer rounded-control border px-3.5 py-1.5 text-left text-body-sm wrap-anywhere focus-ring transition-colors",
              servingId === option.id
                ? "border-foreground bg-card font-semibold shadow-[inset_0_0_0_1px_var(--foreground)]"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      <NumberInput
        aria-label={serving ? "Anzahl" : "Menge"}
        value={amount}
        onValueChange={(value) => onChange({ servingId, amount: value })}
        min={0.01}
        max={10000}
        step={servingId ? 0.5 : 10}
        decimals={2}
        unit={serving ? servingUnit(serving.label) : basis}
      />
    </div>
  );
}
