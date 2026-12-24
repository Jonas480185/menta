"use client";

import { Tagesband, type TagesbandProps } from "@/components/day-band";

const FLASH_MS = 1200;

/** Scrolls to a meal, moves focus there and marks it briefly. */
function revealMeal(mealId: string) {
  const section = document.getElementById(`meal-${mealId}`);
  if (!section) return;
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView?.({ behavior: calm ? "auto" : "smooth", block: "start" });
  section.querySelector<HTMLElement>("[data-meal-heading]")?.focus({ preventScroll: true });
  section.dataset.flash = "";
  window.setTimeout(() => delete section.dataset.flash, FLASH_MS);
}

/** The band of the diary: its segments lead to the meal further down the same page. */
export function DiaryBand(props: Omit<TagesbandProps, "hrefFor">) {
  return (
    <div
      className={props.className}
      onClickCapture={(event) => {
        const href = (event.target as HTMLElement).closest("a")?.getAttribute("href");
        if (!href?.startsWith("#meal-") || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        history.replaceState(null, "", href);
        revealMeal(href.slice("#meal-".length));
      }}
    >
      <Tagesband {...props} className={undefined} hrefFor={(mealId) => `#meal-${mealId}`} />
    </div>
  );
}
