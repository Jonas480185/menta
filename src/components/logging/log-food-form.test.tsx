// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const actions = vi.hoisted(() => ({
  addEntryAction: vi.fn(),
  deleteEntryAction: vi.fn(),
  duplicateEntryAction: vi.fn(),
  quickAddAction: vi.fn(),
  restoreEntryAction: vi.fn(),
  toggleFavoriteAction: vi.fn(),
  updateEntryAction: vi.fn(),
}));
vi.mock("@/app/(app)/log/actions", () => actions);

import { LogFoodForm } from "./log-food-form";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function show(initial: { servingId: string | null; quantity: number }, entryId?: string) {
  actions.addEntryAction.mockResolvedValue({ ok: true, data: { id: "e1", date: "2026-03-18" } });
  render(
    <LogFoodForm
      food={{
        id: "f1",
        name: "Haferflocken",
        brandName: null,
        basis: "g",
        per100: { kcal: 370, proteinG: 13, carbsG: 59, fatG: 7, fiberG: null, sugarG: null },
        servings: [{ id: "s1", label: "1 Portion", grams: 40, isDefault: true }],
        isFavorite: false,
        source: "curated",
      }}
      meals={[
        { id: "m1", name: "Frühstück" },
        { id: "m2", name: "Mittagessen" },
      ]}
      date="2026-03-18"
      initial={{ mealId: "m1", ...initial }}
      entryId={entryId}
      targets={null}
      day={{ meals: [], targetKcal: 2000, activityKcal: 0, isToday: true }}
      returnTo="/today"
    />,
  );
}

const amount = () => (screen.getByRole("textbox", { name: /^(Menge|Anzahl)$/ }) as HTMLInputElement).value;

describe("LogFoodForm", () => {
  it("shows a last amount in plain grams as grams and stores it per 100 g", async () => {
    show({ servingId: null, quantity: 0.8 });

    expect(screen.getByRole("radio", { name: "Gramm" }).getAttribute("aria-checked")).toBe("true");
    expect(amount()).toBe("80");
    await userEvent.click(screen.getByRole("button", { name: "Hinzufügen · 296 kcal" }));
    expect(actions.addEntryAction).toHaveBeenCalledWith({
      date: "2026-03-18",
      mealId: "m1",
      foodId: "f1",
      servingId: null,
      quantity: 0.8,
    });
  });

  it("starts a portion at one and keeps the weight when switching to grams", async () => {
    show({ servingId: null, quantity: 0.8 });

    await userEvent.click(screen.getByRole("radio", { name: "1 Portion" }));
    expect(amount()).toBe("1");
    await userEvent.click(screen.getByRole("radio", { name: "Gramm" }));
    expect(amount()).toBe("40");
  });

  it("saves only what was changed, so a stale tab cannot put an old amount back", async () => {
    actions.updateEntryAction.mockResolvedValue({ ok: true, data: { id: "e1", date: "2026-03-18" } });
    show({ servingId: null, quantity: 2 }, "e1");

    await userEvent.click(screen.getByRole("radio", { name: "Mittagessen" }));
    await userEvent.click(screen.getByRole("button", { name: "Speichern" }));

    expect(actions.updateEntryAction).toHaveBeenCalledWith("e1", { mealId: "m2" });
  });
});
