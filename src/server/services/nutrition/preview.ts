import type { DaySummary } from "./summary";

/** The day as the band draws it, optionally without one entry (the one being edited). */
export function previewDay(day: DaySummary, isToday: boolean, withoutEntryId?: string) {
  return {
    meals: day.meals.map(({ meal, totals, entries }) => {
      const excluded = entries.find((e) => e.id === withoutEntryId);
      return { id: meal.id, label: meal.name, kcal: totals.kcal - (excluded?.totals.kcal ?? 0) };
    }),
    targetKcal: day.targets?.calories ?? null,
    activityKcal: day.activityKcal,
    isToday,
  };
}
