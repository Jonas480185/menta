// @vitest-environment jsdom
import { readFileSync } from "node:fs";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BAND_WIDTH_TIERS, computeDayBand } from "@/domain/day-band";

import { BandBalance } from "./band-balance";
import { BandTrack } from "./band-track";
import { MacroMeters } from "./macro-meters";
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

  it("switches labels in whole pixels, one class per width tier", () => {
    // Fractions of a rem are sorted wrongly in the built CSS, which left two labels on top of each other.
    const source = readFileSync("src/components/day-band/tagesband.tsx", "utf8");
    for (const width of BAND_WIDTH_TIERS.slice(1)) {
      expect(source).toContain(`@min-[${width}px]/band:block`);
      expect(source).toContain(`@min-[${width}px]/band:hidden`);
    }
    expect(source).not.toMatch(/@min-\[[\d.]+rem\]\/band/);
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
    const { container } = render(
      <Tagesband geometry={computeDayBand({ meals, targetKcal: 2200, activityKcal: 488 })} />,
    );
    expect(text(container)).toContain("Ziel 2.200 + 488 Aktivität");
  });

  it("marks the target only once something runs past it", () => {
    const mark = (targetKcal: number) =>
      render(<Tagesband geometry={computeDayBand({ meals, targetKcal })} />).container.querySelector(
        '[data-slot="tagesband-mark"]',
      );
    expect(mark(2200)).toBeNull();
    expect(mark(1000)).not.toBeNull();
    expect(mark(1175)).not.toBeNull();
  });

  it("keeps the eaten total visible when over the target", () => {
    const { container } = render(<Tagesband geometry={computeDayBand({ meals, targetKcal: 1000 })} />);
    expect(text(container)).toContain("1.179 gegessen");
  });

  it("keys segments and legend by number as soon as one name does not fit", () => {
    const geometry = computeDayBand({
      meals: [...meals, { id: "s", label: "Snacks", kcal: 2 }],
      targetKcal: 2200,
    });
    const { container } = render(<Tagesband geometry={geometry} />);
    const legend = container.querySelector('[data-slot="tagesband-legend"]')!;
    expect([...legend.querySelectorAll("li")].map(text)).toEqual([
      "1Frühstück490",
      "2Mittagessen689",
      "3Snacks2",
    ]);
    const keys = [...container.querySelectorAll('[data-slot="tagesband-key"]')];
    expect(keys.map(text)).toEqual(["1", "2", "3"]);
    // Never a name in one segment and a bare number in the next.
    const names = [...container.querySelectorAll('[data-slot="tagesband-name"]')];
    expect(new Set(names.map((n) => n.className)).size).toBeLessThanOrEqual(1);
  });

  it("keeps a visible end past the mark on an upright track that is barely over", () => {
    const geometry = computeDayBand({ meals, targetKcal: 1175 });
    const { container } = render(<BandTrack geometry={geometry} orientation="vertical" />);
    const over = container.querySelectorAll<HTMLElement>('[data-slot="band-track-over"]');
    // The last segment turns orange from the mark, which sits well below the top.
    const last = over[over.length - 1]!;
    expect(parseFloat(last.style.bottom)).toBeLessThan(90);
  });

  it("states the balance, and the overshoot once past the target", () => {
    const { container, rerender } = render(
      <BandBalance geometry={computeDayBand({ meals, targetKcal: 2200 })} />,
    );
    expect(text(container)).toBe("1.021kcal übrig");
    rerender(<BandBalance geometry={computeDayBand({ meals, targetKcal: 1000 })} />);
    expect(text(container)).toBe("179kcal über dem Ziel");
  });
});

describe("MacroMeters", () => {
  const targets = { proteinG: 140, carbsG: 253, fatG: 70 };

  it("marks the target and says by how much only when a macro is over", () => {
    const { container } = render(
      <MacroMeters values={{ proteinG: 140, carbsG: 100, fatG: 121 }} targets={targets} />,
    );
    expect(container.querySelectorAll('[data-slot="macro-target"]')).toHaveLength(1);
    expect(text(container)).toContain("+51 g");
    expect(text(container)).not.toContain("+0 g");
  });
});
