// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { computeDayBand } from "@/domain/day-band";

import { BandBalance } from "./band-balance";
import { describeBand, Tagesband } from "./tagesband";

const meals = [
  { id: "b", label: "Frühstück", kcal: 490 },
  { id: "l", label: "Mittagessen", kcal: 689 },
];
const text = (node: Element) => node.textContent?.replace(/\s+/g, " ").trim();

describe("Tagesband", () => {
  it("links every meal segment with its name and calories", () => {
    render(<Tagesband geometry={computeDayBand({ meals, targetKcal: 2200 })} hrefFor={(id) => `/m/${id}`} />);
    expect(screen.getByRole("link", { name: "Frühstück: 490 kcal" })).toHaveAttribute("href", "/m/b");
    expect(screen.getByRole("link", { name: "Mittagessen: 689 kcal" })).toHaveAttribute("href", "/m/l");
  });

  it("sums the day up in words", () => {
    expect(describeBand(computeDayBand({ meals, targetKcal: 2200 }), true)).toBe(
      "1.179 von 2.200 kcal gegessen, 1.021 kcal übrig. Frühstück 490 kcal, Mittagessen 689 kcal.",
    );
    expect(describeBand(computeDayBand({ meals, targetKcal: 1000 }))).toBe(
      "1.179 von 1.000 kcal gegessen, 179 kcal über dem Ziel.",
    );
    expect(describeBand(computeDayBand({ meals, targetKcal: null }))).toBe("1.179 kcal gegessen.");
  });

  it("splits activity from the base target under the band", () => {
    const { container } = render(<Tagesband geometry={computeDayBand({ meals, targetKcal: 2200, activityKcal: 488 })} />);
    expect(text(container)).toContain("Ziel 2.200 + 488 Aktivität");
  });

  it("states the balance, and the overshoot once past the target", () => {
    const { container, rerender } = render(<BandBalance geometry={computeDayBand({ meals, targetKcal: 2200 })} />);
    expect(text(container)).toBe("1.021kcal übrig");
    rerender(<BandBalance geometry={computeDayBand({ meals, targetKcal: 1000 })} />);
    expect(text(container)).toBe("179kcal über dem Ziel");
  });
});
