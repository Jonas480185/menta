// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { IntakeBucket } from "@/domain/progress";
import { IntakeChart } from "./intake-chart";

afterEach(cleanup);

const bucket = (date: string, kcal: number | null): IntakeBucket => ({
  from: date,
  to: date,
  loggedDays: kcal === null ? 0 : 1,
  kcal,
  proteinG: kcal === null ? null : 120,
  targetKcal: kcal === null ? null : 2000,
  targetProteinG: kcal === null ? null : 140,
});

const buckets = [bucket("2026-03-15", 1900), bucket("2026-03-16", null), bucket("2026-03-17", 2300)];
const columns = () =>
  screen
    .getByRole("group", { name: /Kalorien im Verlauf|Protein im Verlauf/ })
    .querySelectorAll<HTMLButtonElement>("button");

describe("IntakeChart", () => {
  it("names every column with its value and target", () => {
    render(<IntakeChart buckets={buckets} size="day" />);
    expect([...columns()].map((c) => c.getAttribute("aria-label")?.replace(/\u00A0/g, " "))).toEqual([
      "So., 15. März: 1.900 kcal, Ziel 2.000 kcal",
      "Mo., 16. März: nichts eingetragen",
      "Di., 17. März: 2.300 kcal, Ziel 2.000 kcal",
    ]);
  });

  it("is one tab stop that the arrow keys walk through", async () => {
    const user = userEvent.setup();
    render(<IntakeChart buckets={buckets} size="day" />);
    expect([...columns()].map((c) => c.tabIndex)).toEqual([-1, -1, 0]);

    columns()[2]!.focus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(document.activeElement).toBe(columns()[0]);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(columns()[2]);
  });

  it("switches to protein with its own target", async () => {
    const user = userEvent.setup();
    render(<IntakeChart buckets={buckets} size="day" />);
    await user.click(screen.getByRole("radio", { name: "Protein" }));
    expect(
      columns()[0]!
        .getAttribute("aria-label")
        ?.replace(/\u00A0/g, " "),
    ).toBe("So., 15. März: 120 g, Ziel 140 g");
  });
});
