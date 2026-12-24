// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OnboardingWizard } from "./onboarding-wizard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/onboarding/actions", () => ({ completeOnboardingAction: vi.fn() }));
window.scrollTo = () => {};
afterEach(cleanup);

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

function walkTo(title: string) {
  for (let i = 0; i < 10 && heading() !== title; i++) press(/^(Starten|Weiter)$/);
  expect(heading()).toBe(title);
}

describe("OnboardingWizard", () => {
  it("shows how the calorie target is calculated", () => {
    render(<OnboardingWizard today="2026-03-18" />);
    walkTo("Dein Kalorienziel");
    for (const term of ["Grundumsatz", "Geschätzter Erhaltungsbedarf", "Gewähltes Defizit", "Berechnetes Tagesziel"]) {
      expect(screen.getByText(term)).toBeInTheDocument();
    }
  });

  it("points out an own target below the recommended minimum", () => {
    render(<OnboardingWizard today="2026-03-18" />);
    walkTo("Dein Kalorienziel");
    expect(screen.queryByText(/ohne ärztliche Begleitung/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Eigenes Kalorienziel" }), { target: { value: "1000" } });
    expect(screen.getByText(/empfehlen wir kein Ziel ohne ärztliche Begleitung/)).toBeInTheDocument();
  });

  it("ends with an empty band that carries the chosen target", () => {
    const { container } = render(<OnboardingWizard today="2026-03-18" />);
    walkTo("Dein Kalorienziel");
    fireEvent.change(screen.getByRole("textbox", { name: "Eigenes Kalorienziel" }), { target: { value: "2100" } });
    walkTo("Dein Tag ist bereit");
    expect(container.querySelector("[data-slot=tagesband]")).toHaveAttribute("data-status", "empty");
    expect(container.querySelector("[data-slot=band-balance]")?.textContent).toContain("2.100");
    expect(container.textContent).toContain("Ziel 2.100");
    expect(screen.getByRole("button", { name: "Los geht's" })).toBeInTheDocument();
  });

  it("skips the target weight when the weight should stay", () => {
    render(<OnboardingWizard today="2026-03-18" />);
    press("Starten");
    fireEvent.click(screen.getByRole("radio", { name: /Gewicht halten/ }));
    walkTo("Wie aktiv ist dein Alltag?");
    press("Weiter");
    expect(heading()).toBe("Dein Kalorienziel");
    press("Zurück");
    expect(heading()).toBe("Wie aktiv ist dein Alltag?");
  });
});
