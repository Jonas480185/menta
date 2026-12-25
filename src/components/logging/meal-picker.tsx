"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";

export interface MealOption {
  id: string;
  name: string;
}

/** Longer names than the default "Frühstück … Snacks" no longer share one line. */
const LONG_NAME = 14;

/**
 * Single choice of the meal slot. The options wrap instead of scrolling, so no meal is ever cut off
 * at the edge. With many or long names they form two equal columns, so none ends up alone and
 * centred on a line of its own.
 */
export function MealPicker({
  meals,
  value,
  onChange,
  className,
}: {
  meals: MealOption[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const columns = meals.length > 4 || meals.some((m) => m.name.length > LONG_NAME);

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + meals.length) % meals.length;
    refs.current[next]?.focus();
    onChange(meals[next].id);
  }

  return (
    <div
      role="radiogroup"
      aria-label="Mahlzeit"
      className={cn(
        "gap-1 rounded-control bg-surface-inset p-1",
        columns ? "grid grid-cols-2" : "flex flex-wrap",
        className,
      )}
    >
      {meals.map((meal, index) => (
        <button
          key={meal.id}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="button"
          role="radio"
          aria-checked={meal.id === value}
          tabIndex={meal.id === value ? 0 : -1}
          onClick={() => onChange(meal.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className={cn(
            "min-h-11 min-w-0 flex-auto cursor-pointer rounded-sm px-1 text-body-sm font-medium wrap-anywhere focus-ring transition-colors",
            meal.id === value
              ? "bg-card text-foreground shadow-sm dark:bg-surface-3"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {meal.name}
        </button>
      ))}
    </div>
  );
}
