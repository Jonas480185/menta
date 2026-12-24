/**
 * Every UI state the screenshot tool renders. To add one, add one entry to STATES:
 * it is captured in light and dark, on mobile and desktop, and appears on its area's sheet.
 */
import type { Page } from "@playwright/test";
import { id, type Fixtures, type PersonaKey } from "./fixtures";
import { SCREENS_TODAY } from "./clock";
import { addDays } from "../../src/lib/dates";

export type Device = "mobile" | "desktop";

export interface ScreenState {
  area: string;
  name: string;
  /** Signed-in persona (see seed.ts); omit for signed-out pages. */
  user?: PersonaKey;
  path: string | ((fixtures: Fixtures) => string);
  /** Runs before navigating, e.g. to stall or fail a request. */
  prepare?: (page: Page) => Promise<void>;
  /** Interaction after the page has loaded; such states capture the viewport only. */
  act?: (page: Page) => Promise<void>;
  /** Default: true without `act`, false with it. */
  fullPage?: boolean;
  devices?: Device[];
  /** The state is an error page: skip the "no error boundary" check. */
  isError?: boolean;
}

type Options = Omit<ScreenState, "area" | "name" | "path">;

function state(area: string, name: string, path: ScreenState["path"], options: Options = {}): ScreenState {
  return { area, name, path, ...options };
}

const today = SCREENS_TODAY;
const button = (name: string | RegExp) => async (page: Page) => {
  // Exact: "Hinzufügen" must not hit "250 ml Wasser hinzufügen", which would change data.
  await page.getByRole("button", { name, exact: true }).first().click();
};

const entryAction = (entry: string, action: string) => async (page: Page) => {
  await button(`Aktionen für ${entry}`)(page);
  await page.getByRole("menuitem", { name: action }).click();
  if (action !== "Löschen") await page.getByRole("dialog").waitFor();
};

/** For interactions that change data: parallel captures must not act on the same row. */
function oneAtATime(act: (page: Page) => Promise<void>) {
  let previous: Promise<unknown> = Promise.resolve();
  return (page: Page) => {
    const next = previous.then(() => act(page));
    previous = next.catch(() => {});
    return next;
  };
}

const openDetails = async (page: Page) => {
  await page.getByText("Weitere Nährwerte").click();
};

/** Walks the onboarding wizard forward to the step with the given heading. */
function onboardingStep(heading: string, then?: (page: Page) => Promise<void>) {
  return async (page: Page) => {
    for (let i = 0; i < 10; i++) {
      if (await page.getByRole("heading", { name: heading }).isVisible()) break;
      await page.getByRole("button", { name: /^(Starten|Weiter)$/ }).click();
    }
    await page.getByRole("heading", { name: heading }).waitFor();
    await then?.(page);
  };
}

const search = (query: string) => async (page: Page) => {
  await page.getByRole("searchbox").fill(query);
  await page.waitForResponse((r) => r.url().includes("/api/foods/search"));
};

const tabs = (count: number) => async (page: Page) => {
  for (let i = 0; i < count; i++) await page.keyboard.press("Tab");
};

export const STATES: ScreenState[] = [
  // Signed out
  state("auth", "login", "/login"),
  state("auth", "login-expired", "/login?expired=1"),
  state("auth", "login-invalid", "/login", { act: button(/anmelden|einloggen/i), fullPage: true }),
  state("auth", "signup", "/signup"),
  state("auth", "signup-invalid", "/signup", { act: button(/konto erstellen/i), fullPage: true }),
  state("auth", "login-focus", "/login", { act: tabs(2) }),

  // Onboarding
  state("onboarding", "1-welcome", "/onboarding", { user: "fresh" }),
  ...(
    [
      ["2-goal", "Was ist dein Ziel?"],
      ["3-body", "Ein paar Eckdaten"],
      ["4-activity", "Wie aktiv ist dein Alltag?"],
      ["5-weight-goal", "Zielgewicht & Tempo"],
      ["6-calories", "Dein Kalorienziel"],
      ["7-macros", "Makros"],
      ["8-review", "Dein Plan"],
    ] as const
  ).map(([name, heading]) =>
    state("onboarding", name, "/onboarding", { user: "fresh", act: onboardingStep(heading), fullPage: true }),
  ),
  state("onboarding", "7-macros-percent", "/onboarding", {
    user: "fresh",
    act: onboardingStep("Makros", (page) => page.getByRole("radio", { name: "Prozent" }).click()),
    fullPage: true,
  }),

  // Today and diary, one per kind of day
  ...(["empty", "tiny", "partial", "active", "full", "over", "many", "long", "demo"] as const).flatMap(
    (user) => [state("today", user, "/today", { user }), state("diary", user, `/diary/${today}`, { user })],
  ),
  state("today", "focus", "/today", { user: "partial", act: tabs(4) }),
  state("diary", "past-day", `/diary/${addDays(today, -2)}`, { user: "many" }),
  state("diary", "future-day", `/diary/${addDays(today, 2)}`, { user: "partial" }),
  state("diary", "meal-menu", `/diary/${today}`, { user: "partial", act: button("Optionen für Mittagessen") }),
  state("diary", "entry-menu", `/diary/${today}`, { user: "partial", act: button("Aktionen für Skyr natur") }),
  state("diary", "move-sheet", `/diary/${today}`, { user: "partial", act: entryAction("Skyr natur", "Verschieben") }),
  state("diary", "copy-sheet", `/diary/${today}`, { user: "many", act: entryAction("Skyr natur", "Kopieren") }),
  state("diary", "deleted", `/diary/${today}`, {
    user: "scratch",
    act: oneAtATime(async (page) => {
      await page.reload();
      await entryAction("Apfel", "Löschen")(page);
      await page.getByRole("button", { name: "Rückgängig" }).waitFor();
    }),
  }),
  state("diary", "details", `/diary/${today}`, { user: "partial", act: openDetails, fullPage: true }),
  state("diary", "details-unknown", `/diary/${today}`, { user: "long", act: openDetails, fullPage: true }),
  state("diary", "segment-tap", `/diary/${today}`, {
    user: "partial",
    act: async (page) => {
      await page.getByRole("link", { name: "Mittagessen: 689 kcal" }).click();
      await page.locator("section[data-flash]").waitFor();
    },
  }),
  state("diary", "counted", `/diary/${today}`, { user: "counted" }),
  state("diary", "past-over", `/diary/${addDays(today, -2)}`, { user: "counted" }),
  state("diary", "past-empty", `/diary/${addDays(today, -1)}`, { user: "counted" }),
  state("diary", "future-planned", `/diary/${addDays(today, 1)}`, { user: "counted" }),
  state("diary", "focus", `/diary/${today}`, { user: "partial", act: tabs(6) }),

  // Logging
  state("log", "idle", "/log", { user: "partial" }),
  state("log", "idle-new-user", "/log", { user: "empty" }),
  state("log", "results", "/log", { user: "partial", act: search("milch"), fullPage: true }),
  state("log", "results-long", "/log", { user: "long", act: search("knuspermüsli"), fullPage: true }),
  state("log", "no-results", "/log", { user: "partial", act: search("xqzvbn") }),
  state("log", "loading", "/log", {
    user: "partial",
    prepare: async (page) => void (await page.route("**/api/foods/search*", () => {})),
    act: async (page) => {
      await page.getByRole("searchbox").fill("apfel");
      await page.locator("[aria-busy=true]").waitFor();
    },
  }),
  state("log", "search-failed", "/log", {
    user: "partial",
    prepare: async (page) => void (await page.route("**/api/foods/search*", (r) => r.abort())),
    act: async (page) => {
      await page.getByRole("searchbox").fill("apfel");
      await page.getByText("Suche fehlgeschlagen").waitFor();
    },
  }),
  state("log", "focus", "/log", { user: "partial", act: tabs(4) }),

  // Food detail
  state("food", "generic", (f) => `/log/food/${id(f, "partial", "food")}`, { user: "partial" }),
  state("food", "long-name", (f) => `/log/food/${id(f, "long", "food")}`, { user: "long" }),
  state(
    "food",
    "edit-entry",
    (f) => `/log/food/${id(f, "partial", "food")}?entry=${id(f, "partial", "entry")}`,
    {
      user: "partial",
    },
  ),

  // Barcode scan (headless browsers have no camera: the fallback is what shows)
  state("scan", "default", "/scan", {
    user: "partial",
    act: (page) => page.getByText("Kamera wird gestartet").waitFor({ state: "hidden" }),
    fullPage: true,
  }),
  state("scan", "invalid-code", "/scan", {
    user: "partial",
    act: async (page) => {
      await page.getByRole("textbox", { name: "Barcode" }).fill("123");
      await page.getByRole("button", { name: "Suchen" }).click();
    },
  }),

  // Progress and weight
  ...(["7d", "30d", "3m", "6m", "1y"] as const).map((range) =>
    state("progress", range, `/progress?range=${range}`, { user: "many" }),
  ),
  state("progress", "demo", "/progress", { user: "demo" }),
  state("progress", "empty", "/progress", { user: "empty" }),
  state("weight", "history", "/progress/weight", { user: "many" }),
  state("weight", "demo", "/progress/weight", { user: "demo" }),
  state("weight", "first-entry", "/progress/weight", { user: "empty" }),
  state("weight", "log-sheet", "/progress/weight", { user: "many", act: button("Eintragen") }),

  // Recipes
  state("recipes", "list", "/recipes", { user: "many" }),
  state("recipes", "list-long", "/recipes", { user: "long" }),
  state("recipes", "empty", "/recipes", { user: "empty" }),
  state("recipes", "detail", (f) => `/recipes/${id(f, "many", "recipe")}`, { user: "many" }),
  state("recipes", "detail-long", (f) => `/recipes/${id(f, "long", "recipe")}`, { user: "long" }),
  state("recipes", "detail-menu", (f) => `/recipes/${id(f, "many", "recipe")}`, {
    user: "many",
    act: button("Weitere Aktionen"),
  }),
  state("recipes", "delete-dialog", (f) => `/recipes/${id(f, "many", "recipe")}`, {
    user: "many",
    act: async (page) => {
      await page.getByRole("button", { name: "Weitere Aktionen" }).click();
      await page.getByRole("menuitem", { name: /löschen/i }).click();
      await page.getByRole("alertdialog").waitFor();
    },
  }),
  state("recipes", "builder-new", "/recipes/new", { user: "many" }),
  state("recipes", "builder-edit", (f) => `/recipes/${id(f, "long", "recipe")}/edit`, { user: "long" }),
  state("recipes", "ingredient-picker", "/recipes/new", {
    user: "many",
    act: async (page) => {
      await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("searchbox").fill("tomate");
      await dialog.getByRole("list", { name: "Suchergebnisse" }).waitFor();
    },
  }),

  // Own foods
  state("foods", "list", "/foods", { user: "many" }),
  state("foods", "list-long", "/foods", { user: "long" }),
  state("foods", "empty", "/foods", { user: "empty" }),
  state("foods", "new", "/foods/new", { user: "many" }),
  state("foods", "new-from-barcode", "/foods/new?barcode=4000417025005&from=log", { user: "many" }),
  state("foods", "edit", (f) => `/foods/${id(f, "many", "ownFood")}/edit`, { user: "many" }),

  // Activity and water
  state("activity", "day", "/activity", { user: "many" }),
  state("activity", "counted", "/activity", { user: "counted" }),
  state("activity", "past-day", `/activity?date=${addDays(today, -1)}`, { user: "counted" }),
  state("activity", "empty", "/activity", { user: "empty" }),
  state("activity", "over", "/activity", { user: "over" }),
  state("activity", "add-sheet", "/activity", { user: "many", act: button("Hinzufügen") }),
  state("activity", "custom-sheet", "/activity", {
    user: "many",
    act: async (page) => {
      await button("Hinzufügen")(page);
      await page.getByRole("button", { name: /eigene/i }).click();
    },
  }),
  state("activity", "steps-sheet", "/activity", { user: "many", act: button("Schritte bearbeiten") }),

  state("achievements", "unlocked", "/achievements", { user: "many" }),
  state("achievements", "empty", "/achievements", { user: "empty" }),

  // Settings
  state("settings", "overview", "/settings", { user: "partial" }),
  state("settings", "goals", "/settings/goals", { user: "partial" }),
  state("settings", "goals-day-profiles", "/settings/goals", { user: "many" }),
  state("settings", "profile", "/settings/profile", { user: "partial" }),
  state("settings", "meals", "/settings/meals", { user: "many" }),
  state("settings", "account", "/settings/account", { user: "partial" }),
  state("settings", "account-long", "/settings/account", { user: "long" }),
  state("settings", "delete-dialog", "/settings/account", {
    user: "partial",
    act: async (page) => {
      await page.getByRole("button", { name: /konto löschen/i }).click();
      await page.getByRole("dialog").or(page.getByRole("alertdialog")).waitFor();
    },
  }),

  // Shell: help dialog, error and not-found pages
  state("shell", "shortcuts", "/today", {
    user: "partial",
    devices: ["desktop"],
    act: async (page) => {
      await page.keyboard.press("?");
      await page.getByRole("dialog").waitFor();
    },
  }),
  state("shell", "error", "/today", { user: "broken", isError: true }),
  state("shell", "not-found", "/gibt-es-nicht", { user: "partial" }),
  state("shell", "recipe-not-found", "/recipes/00000000-0000-4000-8000-000000000000", { user: "partial" }),
];
