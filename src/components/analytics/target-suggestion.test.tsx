// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ accept: vi.fn(), undo: vi.fn() }));
vi.mock("@/app/(app)/progress/expenditure-actions", () => ({
  acceptSuggestedTargetAction: actions.accept,
  undoSuggestedTargetAction: actions.undo,
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import type { TargetSuggestion } from "@/domain/energy-balance";
import { TargetSuggestionPanel } from "./target-suggestion";

const available: TargetSuggestion = {
  status: "available",
  targetKcal: 2100,
  currentTargetKcal: 1800,
  differenceKcal: 300,
  baseExpenditureKcal: 2600,
  addedActivityKcal: 0,
  floorApplied: false,
  warnings: [],
};
const accepted = { targetKcal: 2100, previous: { targetKcal: 1800, source: "manual" } };

beforeEach(() => {
  actions.accept.mockReset().mockResolvedValue({ ok: true, data: accepted });
  actions.undo.mockReset().mockResolvedValue({ ok: true, data: accepted.previous });
});
afterEach(cleanup);

describe("TargetSuggestionPanel", () => {
  it("accepts the shown target, keeps the way back after a refresh and undoes it", async () => {
    const user = userEvent.setup();
    const view = render(<TargetSuggestionPanel suggestion={available} notes={[]} />);
    await user.click(screen.getByRole("button", { name: "Als Tagesziel übernehmen" }));
    expect(actions.accept).toHaveBeenCalledWith({ targetKcal: 2100 });

    // The page refreshes and no longer has a suggestion to offer.
    view.rerender(
      <TargetSuggestionPanel suggestion={{ status: "none", reason: "difference_too_small" }} notes={[]} />,
    );
    await user.click(screen.getByRole("button", { name: "Rückgängig" }));
    expect(actions.undo).toHaveBeenCalledWith(accepted);
  });

  it("says why there is no suggestion and where to go", () => {
    render(<TargetSuggestionPanel suggestion={{ status: "none", reason: "no_current_target" }} notes={[]} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: "Ziel festlegen" }).getAttribute("href")).toBe("/settings/goals");
  });
});
