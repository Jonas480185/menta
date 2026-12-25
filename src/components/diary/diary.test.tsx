// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { computeDayBand } from "@/domain/day-band";

const actions = vi.hoisted(() => ({
  copyDiaryEntriesAction: vi.fn(),
  removeDiaryEntriesAction: vi.fn(),
  deleteEntryAction: vi.fn(),
  restoreEntryAction: vi.fn(),
  updateEntryAction: vi.fn(),
}));
vi.mock("@/app/(app)/diary/actions", () => actions);
vi.mock("@/app/(app)/log/actions", () => actions);

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { DiaryBand } from "./diary-band";
import { EntryMenu } from "./entry-menu";
import { MealMenu } from "./meal-menu";

const DATE = "2026-03-18";
const meals = [
  { id: "m1", name: "Frühstück" },
  { id: "m2", name: "Abendessen" },
];
const ok = (data: unknown) => Promise.resolve({ ok: true, data });
/** The "Rückgängig" button of the last toast. */
const undo = () => toast.mock.calls.at(-1)![1].action.onClick();

beforeEach(() => {
  // Radix menus use pointer capture and scrolling, which jsdom lacks.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia = vi
    .fn()
    .mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  for (const mock of Object.values(actions)) mock.mockReset();
  toast.mockReset();
  toast.error.mockReset();
});
afterEach(cleanup);

async function choose(trigger: string, item: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: trigger }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
  return user;
}

function renderEntry() {
  render(
    <EntryMenu
      entry={{ id: "e1", name: "Skyr", editHref: "/log/food/f1?entry=e1" }}
      slot={{ date: DATE, mealId: "m1" }}
      meals={meals}
      today={DATE}
    />,
  );
}

describe("EntryMenu", () => {
  it("deletes and brings the entry back", async () => {
    const row = { id: "e1" };
    actions.deleteEntryAction.mockReturnValue(ok(row));
    actions.restoreEntryAction.mockReturnValue(ok(undefined));
    renderEntry();

    await choose("Aktionen für Skyr", "Löschen");
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith("Skyr gelöscht", expect.anything()));
    expect(actions.deleteEntryAction).toHaveBeenCalledWith("e1");
    undo();
    await vi.waitFor(() => expect(actions.restoreEntryAction).toHaveBeenCalledWith(row));
  });

  it("moves to another meal and back", async () => {
    actions.updateEntryAction.mockReturnValue(ok({}));
    renderEntry();

    const user = await choose("Aktionen für Skyr", "Verschieben");
    const submit = await screen.findByRole("button", { name: "Verschieben" });
    expect(submit).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("radio", { name: "Abendessen" }));
    await user.click(submit);

    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith("Skyr verschoben: Abendessen, heute", expect.anything()),
    );
    expect(actions.updateEntryAction).toHaveBeenLastCalledWith("e1", { date: DATE, mealId: "m2" });
    undo();
    await vi.waitFor(() =>
      expect(actions.updateEntryAction).toHaveBeenLastCalledWith("e1", { date: DATE, mealId: "m1" }),
    );
  });

  it("duplicates in place and removes the copy on undo", async () => {
    actions.copyDiaryEntriesAction.mockReturnValue(ok({ ids: ["e2"] }));
    actions.removeDiaryEntriesAction.mockReturnValue(ok({ removed: 1 }));
    renderEntry();

    await choose("Aktionen für Skyr", "Duplizieren");
    await vi.waitFor(() => expect(toast).toHaveBeenCalled());
    expect(actions.copyDiaryEntriesAction).toHaveBeenCalledWith({
      from: { date: DATE, entryId: "e1" },
      to: { date: DATE, mealId: "m1" },
    });
    undo();
    await vi.waitFor(() => expect(actions.removeDiaryEntriesAction).toHaveBeenCalledWith({ ids: ["e2"] }));
  });

  it("says why when the action fails", async () => {
    actions.deleteEntryAction.mockReturnValue(
      Promise.resolve({ ok: false, error: { message: "Eintrag nicht gefunden." } }),
    );
    renderEntry();

    await choose("Aktionen für Skyr", "Löschen");
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Eintrag nicht gefunden."));
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("MealMenu", () => {
  it("copies the meal to tomorrow", async () => {
    actions.copyDiaryEntriesAction.mockReturnValue(ok({ ids: ["a", "b"] }));
    render(<MealMenu date={DATE} today={DATE} meal={meals[0]!} meals={meals} hasEntries canReceive />);

    await choose("Optionen für Frühstück", "Auf morgen kopieren");
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith("2 Einträge kopiert: morgen", expect.anything()),
    );
    expect(actions.copyDiaryEntriesAction).toHaveBeenCalledWith({
      from: { date: DATE, mealId: "m1" },
      to: { date: "2026-03-19", mealId: "m1" },
    });
  });

  it("says so when the day before holds nothing", async () => {
    actions.copyDiaryEntriesAction.mockReturnValue(ok({ ids: [] }));
    render(
      <MealMenu date={DATE} today={DATE} meal={meals[0]!} meals={meals} hasEntries={false} canReceive />,
    );

    await choose("Optionen für Frühstück", "Von gestern übernehmen");
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith("Nichts zum Kopieren gefunden"));
  });
});

describe("DiaryBand", () => {
  it("leads from a segment to its meal and puts focus there", async () => {
    const geometry = computeDayBand({
      meals: [{ id: "m1", label: "Frühstück", kcal: 500 }],
      targetKcal: 2000,
    });
    render(
      <>
        <DiaryBand geometry={geometry} />
        <section id="meal-m1">
          <h3 data-meal-heading tabIndex={-1}>
            Frühstück
          </h3>
        </section>
      </>,
    );

    await userEvent.setup().click(screen.getByRole("link", { name: "Frühstück: 500 kcal" }));

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Frühstück" }));
    expect(window.location.hash).toBe("#meal-m1");
    expect(document.getElementById("meal-m1")!.dataset.flash).toBeDefined();
  });
});
