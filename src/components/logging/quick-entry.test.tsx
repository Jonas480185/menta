// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { QuickEntryChoice, QuickEntryItem } from "@/server/services/quick-entry";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const actions = vi.hoisted(() => ({
  resolveQuickEntryAction: vi.fn(),
  chooseQuickEntryFoodAction: vi.fn(),
  logQuickEntryAction: vi.fn(),
  undoQuickEntryAction: vi.fn(),
}));
vi.mock("@/app/(app)/log/quick-entry-actions", () => actions);

const toasts = vi.hoisted(() => ({ undo: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({
  undoToast: toasts.undo,
  toast: { success: toasts.success, error: toasts.error },
}));

import { QuickEntry } from "./quick-entry";
import { stashQuickEntry } from "./quick-entry-stash";

function choice(id: string, name: string, grams: number): QuickEntryChoice {
  return {
    food: {
      id,
      name,
      brandName: null,
      source: "curated",
      basis: "g",
      per100: { kcal: 100, proteinG: 1, carbsG: 2, fatG: 3 },
    },
    confidence: "high",
    fromHistory: false,
    servings: [{ id: `${id}-piece`, label: "1 Stück", grams: 50 }],
    servingId: null,
    servingLabel: "100 g",
    quantity: grams / 100,
    grams,
    nutrients: { kcal: grams, proteinG: 1, carbsG: 2, fatG: 3 },
    assumptions: ["Menge angenommen: 100 g"],
  };
}

function item(raw: string, match: QuickEntryChoice | null): QuickEntryItem {
  return { raw, name: raw, parsed: { raw, name: raw, quantity: null, unit: null }, match, alternatives: [] };
}

const oats = choice("oats", "Haferflocken", 80);
const banana = choice("banana", "Banane", 120);

function setup() {
  render(
    <QuickEntry
      date="2026-03-18"
      initialMealId="m1"
      meals={[
        { id: "m1", name: "Frühstück" },
        { id: "m2", name: "Snacks" },
      ]}
      day={{ meals: [], targetKcal: 2000, activityKcal: 0, isToday: true }}
      returnTo="/today"
    />,
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.clearAllMocks();
  actions.resolveQuickEntryAction.mockResolvedValue({
    ok: true,
    data: {
      items: [item("Haferflocken", oats), item("Banane", banana), item("Currywurst", null)],
      omitted: [],
      truncated: false,
    },
  });
  actions.logQuickEntryAction.mockResolvedValue({ ok: true, data: { entryIds: ["e1"] } });
  actions.undoQuickEntryAction.mockResolvedValue({ ok: true, data: { removed: 1 } });
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

async function review() {
  const user = setup();
  await user.type(
    screen.getByRole("textbox", { name: "Was hast du gegessen?" }),
    "Haferflocken, Banane, Currywurst{Enter}",
  );
  await screen.findByRole("list", { name: "Erkannte Lebensmittel" });
  return user;
}

describe("QuickEntry", () => {
  it("logs the edited list into the chosen meal and offers to undo it", async () => {
    const user = await review();

    await user.click(screen.getByRole("button", { name: "Banane entfernen" }));
    const amount = screen.getByRole("textbox", { name: "Menge für Haferflocken" });
    await user.clear(amount);
    await user.type(amount, "60");
    // A typed amount replaces the guess about it.
    expect(screen.queryByText("Menge angenommen: 100 g")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Snacks" }));
    await user.click(screen.getByRole("button", { name: "1 Eintrag loggen" }));

    expect(actions.logQuickEntryAction).toHaveBeenCalledWith({
      date: "2026-03-18",
      mealId: "m2",
      items: [{ foodId: "oats", servingId: null, quantity: 0.6 }],
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/today"));
    toasts.undo.mock.calls[0]![1].onUndo();
    expect(actions.undoQuickEntryAction).toHaveBeenCalledWith(["e1"]);
  });

  it("keeps an unrecognised line visible until a food is picked for it", async () => {
    await review();
    const list = screen.getByRole("list", { name: "Erkannte Lebensmittel" });

    expect(within(list).getByText("Nicht erkannt. Wird nicht geloggt.")).toBeTruthy();
    expect(screen.getByText("1 ohne Treffer bleibt weg")).toBeTruthy();
    expect(screen.getByRole("button", { name: "2 Einträge loggen" })).toBeTruthy();
  });

  it("leaves an absurd or zero amount out until it is corrected", async () => {
    const user = await review();
    const amount = screen.getByRole("textbox", { name: "Menge für Haferflocken" });

    await user.clear(amount);
    await user.type(amount, "10000");
    expect(screen.getByText(/Ungewöhnlich große Menge/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "1 Eintrag loggen" })).toBeTruthy();

    await user.clear(amount);
    await user.type(amount, "0");
    await user.tab();
    expect((amount as HTMLInputElement).value).toBe("0");
    expect(screen.getByText("Menge fehlt. Wird so nicht geloggt.")).toBeTruthy();
  });

  it("switches the unit without changing how much food it is", async () => {
    const user = await review();
    const unit = screen.getByRole("combobox", { name: "Einheit für Banane" });

    await user.selectOptions(unit, "banana-piece");
    expect((screen.getByRole("textbox", { name: "Menge für Banane" }) as HTMLInputElement).value).toBe("1");
    await user.selectOptions(unit, "");
    expect((screen.getByRole("textbox", { name: "Menge für Banane" }) as HTMLInputElement).value).toBe("50");
  });

  it("resolves text handed over from another screen", async () => {
    stashQuickEntry("eine Banane");
    setup();

    await screen.findByRole("list", { name: "Erkannte Lebensmittel" });
    expect(actions.resolveQuickEntryAction).toHaveBeenCalledWith("eine Banane");
  });

  it("keeps the text and offers another try when resolving fails", async () => {
    actions.resolveQuickEntryAction.mockRejectedValueOnce(new Error("offline"));
    const user = setup();
    await user.type(screen.getByRole("textbox", { name: "Was hast du gegessen?" }), "eine Banane{Enter}");

    expect((await screen.findByRole("alert")).textContent).toContain("Verbindung fehlgeschlagen");
    await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    await screen.findByRole("list", { name: "Erkannte Lebensmittel" });
  });
});
