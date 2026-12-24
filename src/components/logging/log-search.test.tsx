// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FoodListItem } from "@/server/services/foods";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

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

import { LogSearch } from "./log-search";
import { takeQuickEntry } from "./quick-entry-stash";

const recent: FoodListItem = {
  id: "f1",
  name: "Haferflocken",
  brandName: null,
  source: "curated",
  section: "recent",
  per100: { kcal: 370, proteinG: 13, carbsG: 59, fatG: 7 },
  basis: "g",
  serving: null,
};

const fetchMock = vi.fn();
const show = () =>
  render(<LogSearch date="2026-03-18" mealId="m1" quickPicks={[recent]} aside={<p>Vorschläge</p>} />);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("LogSearch", () => {
  it("re-logs a usual food with one tap and offers to undo it", async () => {
    actions.quickAddAction.mockResolvedValue({
      ok: true,
      data: { id: "e1", name: "Haferflocken", kcal: 259 },
    });
    show();

    await userEvent.click(screen.getByRole("button", { name: "Haferflocken erneut loggen" }));

    expect(actions.quickAddAction).toHaveBeenCalledWith({ foodId: "f1", date: "2026-03-18", mealId: "m1" });
    await waitFor(() =>
      expect(toasts.undo).toHaveBeenCalledWith("Haferflocken geloggt · 259 kcal", expect.anything()),
    );
  });

  it("offers to read a typed list as several foods and hands the text over", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ items: [], external: "skipped" }) });
    show();

    await userEvent.type(screen.getByRole("searchbox"), "2 Eier, Banane");
    await userEvent.click(screen.getByRole("button", { name: /2 Lebensmittel auf einmal loggen/ }));

    expect(router.push).toHaveBeenCalledWith("/log/text?date=2026-03-18&meal=m1");
    expect(takeQuickEntry()).toBe("2 Eier, Banane");
  });

  it("says when the search failed and recovers on retry", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [{ ...recent, id: "f2", name: "Apfel", section: "database" }],
        external: "skipped",
      }),
    });
    show();

    await userEvent.type(screen.getByRole("searchbox"), "apfel");
    await userEvent.click(await screen.findByRole("button", { name: "Erneut versuchen" }));

    expect(await screen.findByRole("link", { name: /^Apfel/ })).toBeTruthy();
  });
});
