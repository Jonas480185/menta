// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MacroChips } from "./macro-chips";

afterEach(cleanup);

describe("MacroChips", () => {
  it("MacroChips exposes full nutrient names to screen readers", () => {
    const { container } = render(<MacroChips protein={12.4} carbs={30} fat={5} kcal={230} />);
    expect(container).toHaveTextContent("230kcal");
    expect(screen.getByText("Protein")).toHaveClass("sr-only");
    expect(screen.getByText("Kohlenhydrate")).toHaveClass("sr-only");
  });
});
