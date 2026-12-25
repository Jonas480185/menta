// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { buildWeek } from "./week";
import { WeekStrip } from "./week-strip";

afterEach(cleanup);

const week = buildWeek(
  "2026-03-18",
  [
    { date: "2026-03-16", kcal: 2040, target: 2000 },
    { date: "2026-03-17", kcal: 1200, target: 2000 },
  ],
  2000,
);

describe("WeekStrip", () => {
  it("words a day like the band: any amount past the target is over", () => {
    render(<WeekStrip days={week} selected="2026-03-18" today="2026-03-18" />);
    expect(screen.getByRole("link", { name: "Mo. 16.: 2.040 kcal, 40 kcal über dem Ziel" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Di. 17.: 1.200 kcal, unter dem Ziel" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Do. 19.: noch nichts geplant" })).toBeDefined();
  });

  it("links days still to come only where they can be planned", () => {
    render(<WeekStrip days={week} selected="2026-03-18" today="2026-03-18" linkFuture />);
    expect(screen.getByRole("link", { name: "Do. 19.: noch nichts geplant" }).getAttribute("href")).toBe(
      "/diary/2026-03-19",
    );
  });
});
