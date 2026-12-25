// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OnboardingWizard } from "./onboarding-wizard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/app/onboarding/actions", () => ({ completeOnboardingAction: vi.fn() }));
window.scrollTo = () => {};
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/onboarding");
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
const birthday = (value: string) =>
  fireEvent.change(screen.getByLabelText(/^Geburtsdatum/), { target: { value } });

const ADULT = { birthDate: "1990-05-01", height: "175", weight: "80" };

function fillBody({ birthDate, height, weight } = ADULT) {
  birthday(birthDate);
  type("Größe", height);
  type("Gewicht", weight);
}

function walkTo(title: string, body = ADULT) {
  for (let i = 0; i < 10 && heading() !== title; i++) {
    if (heading() === "Ein paar Eckdaten") fillBody(body);
    if (heading() === "Zielgewicht & Tempo") type("Zielgewicht", "72");
    press(/^(Starten|Weiter)$/);
  }
  expect(heading()).toBe(title);
}

describe("OnboardingWizard", () => {
  it("shows how the calorie target is calculated", () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Dein Kalorienziel");
    for (const term of [
      "Grundumsatz",
      "Geschätzter Erhaltungsbedarf",
      "Gewähltes Defizit",
      "Berechnetes Tagesziel",
    ]) {
      expect(screen.getByText(term)).toBeInTheDocument();
    }
  });

  it("points out an own target below the recommended minimum", () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Dein Kalorienziel");
    expect(screen.queryByText(/ohne ärztliche Begleitung/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Eigenes Kalorienziel" }), {
      target: { value: "1000" },
    });
    expect(screen.getByText(/empfehlen wir kein Ziel ohne ärztliche Begleitung/)).toBeInTheDocument();
  });

  it("ends with an empty band that carries the chosen target", () => {
    const { container } = render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Dein Kalorienziel");
    fireEvent.change(screen.getByRole("textbox", { name: "Eigenes Kalorienziel" }), {
      target: { value: "2100" },
    });
    walkTo("Dein Tag ist bereit");
    expect(container.querySelector("[data-slot=tagesband]")).toHaveAttribute("data-status", "empty");
    expect(container.querySelector("[data-slot=band-balance]")?.textContent).toContain("2.100");
    expect(container.textContent).toContain("Ziel 2.100");
    expect(screen.getByRole("button", { name: "Los geht's" })).toBeInTheDocument();
  });

  it("skips the target weight when the weight should stay", async () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    press("Starten");
    fireEvent.click(screen.getByRole("radio", { name: /Gewicht halten/ }));
    walkTo("Wie aktiv ist dein Alltag?");
    press("Weiter");
    expect(heading()).toBe("Dein Kalorienziel");
    press("Zurück");
    await waitFor(() => expect(heading()).toBe("Wie aktiv ist dein Alltag?"));
  });

  it("starts with empty body data and asks for it on the step itself", () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Ein paar Eckdaten");
    expect(screen.getByLabelText(/^Geburtsdatum/)).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Größe" })).toHaveValue("");
    press("Weiter");
    expect(heading()).toBe("Ein paar Eckdaten");
    for (const message of [/dein Geburtsdatum an/, /deine Größe an/, /dein Gewicht an/]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
  });

  it("names the age range and does not go on with an implausible height", () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Ein paar Eckdaten");
    fillBody({ birthDate: "2020-01-01", height: "20", weight: "80" });
    press("Weiter");
    expect(heading()).toBe("Ein paar Eckdaten");
    expect(screen.getByText(/von 14 bis 120 Jahren/)).toBeInTheDocument();
  });

  it("does not offer losing weight to somebody under 18", async () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Wie aktiv ist dein Alltag?", { birthDate: "2010-01-01", height: "175", weight: "65" });
    press("Zurück");
    await waitFor(() => expect(heading()).toBe("Ein paar Eckdaten"));
    press("Zurück");
    await waitFor(() => expect(heading()).toBe("Was ist dein Ziel?"));
    expect(screen.queryByRole("radio", { name: /Abnehmen/ })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Gewicht halten/ })).toBeChecked();
    expect(screen.getByText(/unter 18/i)).toBeInTheDocument();
  });

  it("rejects a target weight below the healthy range and offers to keep the weight", () => {
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    walkTo("Zielgewicht & Tempo");
    type("Zielgewicht", "50");
    press("Weiter");
    expect(heading()).toBe("Zielgewicht & Tempo");
    expect(screen.getByText(/mindestens 56,7 kg/)).toBeInTheDocument();
    press("Stattdessen Gewicht halten");
    expect(heading()).toBe("Dein Kalorienziel");
  });

  it("keeps step and answers over a reload", async () => {
    const first = render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    await act(async () => {}); // the stored answers are read right after mounting
    walkTo("Dein Kalorienziel");
    first.unmount();
    render(<OnboardingWizard today="2026-03-18" userKey="u1" />);
    await waitFor(() => expect(heading()).toBe("Dein Kalorienziel"));
    press("Zurück");
    await waitFor(() => expect(heading()).toBe("Zielgewicht & Tempo"));
    expect(screen.getByRole("textbox", { name: "Zielgewicht" })).toHaveValue("72");
  });
});
