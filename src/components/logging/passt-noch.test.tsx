// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Suggestions } from "@/domain/suggestions/types";

const actions = vi.hoisted(() => ({
  addEntryAction: vi.fn(),
  deleteEntryAction: vi.fn(),
  quickAddAction: vi.fn(),
}));
vi.mock("@/app/(app)/log/actions", () => actions);

const toasts = vi.hoisted(() => ({ undo: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({
  undoToast: toasts.undo,
  toast: { success: toasts.success, error: toasts.error },
}));

import { PasstNoch } from "./passt-noch";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const suggestions: Suggestions = {
  date: "2026-03-18",
  remaining: { kcal: 600, proteinG: 40, carbsG: 60, fatG: 20 },
  empty: null,
  items: [
    {
      foodId: "f1",
      name: "Gouda",
      brandName: null,
      kind: "food",
      isFavorite: false,
      servingId: "s1",
      servingLabel: "1 Scheibe",
      quantity: 2,
      grams: 60,
      portionLabel: "2 Scheiben (60 g)",
      isUsualPortion: true,
      kcal: 210,
      proteinG: 14,
      carbsG: 0,
      fatG: 17,
      reason: "14 g Protein, 210 kcal",
    },
  ],
};

const show = (value: Suggestions) => render(<PasstNoch suggestions={value} mealId="m1" mealName="Snacks" />);

describe("PasstNoch", () => {
  it("logs the shown portion with one tap and takes it back on undo", async () => {
    actions.addEntryAction.mockResolvedValue({ ok: true, data: { id: "e1", date: "2026-03-18" } });
    actions.deleteEntryAction.mockResolvedValue({ ok: true });
    show(suggestions);

    await userEvent.click(screen.getByRole("button", { name: /Gouda.*zu Snacks hinzufügen/ }));

    expect(actions.addEntryAction).toHaveBeenCalledWith({
      date: "2026-03-18",
      mealId: "m1",
      foodId: "f1",
      servingId: "s1",
      quantity: 2,
    });
    await waitFor(() => expect(toasts.undo).toHaveBeenCalled());
    toasts.undo.mock.calls[0]![1].onUndo();
    expect(actions.deleteEntryAction).toHaveBeenCalledWith("e1");
  });

  it.each(["no_targets", "no_history", "budget_reached"] as const)("stays silent for %s", (reason) => {
    const { container } = show({ ...suggestions, items: [], empty: { reason, message: "Text" } });
    expect(container.firstChild).toBeNull();
  });

  it("says in one sentence that little is left", () => {
    show({ ...suggestions, items: [], empty: { reason: "little_budget", message: "Nur noch wenig offen." } });
    expect(screen.getByText("Nur noch wenig offen.")).toBeTruthy();
  });
});
