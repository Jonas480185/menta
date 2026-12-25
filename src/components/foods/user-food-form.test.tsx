// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail } from "@/lib/result";
import { UserFoodForm, type UserFoodFormValues } from "./user-food-form";

const save = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  unstable_rethrow: () => {},
}));
vi.mock("@/app/(app)/foods/actions", () => ({
  saveUserFoodAction: save,
  archiveUserFoodAction: vi.fn(),
}));

const initial: UserFoodFormValues = {
  name: "Müsli",
  brandName: null,
  barcode: null,
  basis: "g",
  servingLabel: "1 Becher",
  servingGrams: 150,
  kcal: 200,
  proteinG: 10,
  carbsG: 10,
  fatG: 2,
  fiberG: null,
  sugarG: null,
  saltG: null,
};

beforeEach(() => save.mockReset());
afterEach(cleanup);

describe("UserFoodForm", () => {
  it("shows what the server rejects under its field and focuses the first one", async () => {
    save.mockResolvedValue(
      fail("VALIDATION", "Bitte Eingaben prüfen.", {
        servingLabel: ["Bitte gib der Portion einen Namen."],
        kcal: ["Mehr als 900 kcal pro 100 g sind nicht möglich."],
      }),
    );
    const user = userEvent.setup();
    render(<UserFoodForm id={null} initial={initial} />);

    await user.click(screen.getByRole("button", { name: "Speichern" }));

    const label = screen.getByRole("textbox", { name: "Portionsname" });
    expect(label.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Bitte gib der Portion einen Namen.")).toBeTruthy();
    expect(screen.getByText("Mehr als 900 kcal pro 100 g sind nicht möglich.")).toBeTruthy();
    expect(document.activeElement).toBe(label);
  });

  it("shows an error that belongs to no field above the save button", async () => {
    save.mockResolvedValue(
      fail("VALIDATION", "Bitte Eingaben prüfen.", {
        nutrients: ["Eiweiß, Kohlenhydrate und Fett ergeben mehr als 100 g pro 100 g."],
      }),
    );
    render(<UserFoodForm id={null} initial={initial} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Speichern" }));
    expect(screen.getByRole("alert").textContent).toContain("ergeben mehr als 100 g");
  });

  it("stops typing where the server would cut off", () => {
    render(<UserFoodForm id={null} initial={initial} />);
    const max = (name: string) => screen.getByRole("textbox", { name }).getAttribute("maxlength");
    expect(max("Name")).toBe("120");
    expect(max("Marke")).toBe("80");
    expect(max("Portionsname")).toBe("40");
  });
});
