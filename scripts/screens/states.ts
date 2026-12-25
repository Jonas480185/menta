/**
 * Every UI state the screenshot tool renders. To add one, add one entry to STATES:
 * it is captured in light and dark, on mobile and desktop, and appears on its area's sheet.
 */
import type { Page } from "@playwright/test";
import { id, type Fixtures, type PersonaKey } from "./fixtures";
import { SCREENS_TODAY } from "./clock";
import { addDays } from "../../src/lib/dates";
import { demoStartPage } from "../../src/server/auth/demo-page";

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
  /**
   * Takes back what `act` saved. Shots of such a state run one at a time, so each starts from
   * the same data.
   */
  restore?: (page: Page) => Promise<void>;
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

/** The wizard starts empty, so the walk has to answer what it requires. */
async function fillOnboardingStep(page: Page) {
  const birthDate = page.getByLabel(/^Geburtsdatum/);
  if (await birthDate.isVisible()) {
    await birthDate.fill("1992-04-12");
    await page.getByRole("textbox", { name: "Größe" }).fill("174");
    await page.getByRole("textbox", { name: "Gewicht", exact: true }).fill("78");
  }
  const target = page.getByRole("textbox", { name: "Zielgewicht" });
  if (await target.isVisible()) await target.fill("72");
}

/** Walks the onboarding wizard forward to the step with the given heading. */
function onboardingStep(heading: string, then?: (page: Page) => Promise<void>) {
  return async (page: Page) => {
    for (let i = 0; i < 10; i++) {
      if (await page.getByRole("heading", { name: heading }).isVisible()) break;
      await fillOnboardingStep(page);
      await page.getByRole("button", { name: /^(Starten|Weiter)$/ }).click();
    }
    await page.getByRole("heading", { name: heading }).waitFor();
    await then?.(page);
  };
}

/** Stops at the body step, answers it as given and presses on. */
function onboardingBody(
  body: { birthDate: string; height: string; weight: string } | null,
  then?: (page: Page) => Promise<void>,
) {
  return onboardingStep("Ein paar Eckdaten", async (page) => {
    if (body) {
      await page.getByLabel(/^Geburtsdatum/).fill(body.birthDate);
      await page.getByRole("textbox", { name: "Größe" }).fill(body.height);
      await page.getByRole("textbox", { name: "Gewicht", exact: true }).fill(body.weight);
    }
    await then?.(page);
  });
}

/** From the answered body step on to a later one, keeping those answers. */
const onwards = (heading: string) => async (page: Page) => {
  for (let i = 0; i < 6; i++) {
    if (await page.getByRole("heading", { name: heading }).isVisible()) return;
    await page.getByRole("button", { name: "Weiter" }).click();
  }
  await page.getByRole("heading", { name: heading }).waitFor();
};

const MINOR = { birthDate: "2011-05-01", height: "168", weight: "58" };
const UNDERWEIGHT = { birthDate: "1995-05-01", height: "175", weight: "52" };

const search = (query: string) => async (page: Page) => {
  await page.getByRole("searchbox").fill(query);
  await page.waitForResponse((r) => r.url().includes("/api/foods/search"));
  // The response arriving is not the list being painted; a busy machine captured the skeleton.
  await page.locator("[aria-busy=true]").first().waitFor({ state: "hidden" });
};

/** Fills the text entry page and waits for the review list. */
const typeMeal = (text: string, then?: (page: Page) => Promise<void>) => async (page: Page) => {
  await page.getByRole("textbox", { name: "Was hast du gegessen?" }).fill(text);
  await page.getByRole("button", { name: "Erkennen" }).click();
  await page.getByRole("list", { name: "Erkannte Lebensmittel" }).waitFor();
  await then?.(page);
};

const MEAL_TEXT = "2 Eier, 80 g Haferflocken, eine Banane und Currywurst";

/** Server actions are POSTs to the page: stall or drop them to see the states in between. */
const onAction = (handle: "stall" | "abort") => async (page: Page) => {
  await page.route("**/log/text*", (route) => {
    if (route.request().method() !== "POST") return void route.continue();
    if (handle === "abort") return void route.abort();
  });
};

const submitText = (waitFor: string) => async (page: Page) => {
  await page.getByRole("textbox", { name: "Was hast du gegessen?" }).fill(MEAL_TEXT);
  await page.getByRole("button", { name: "Erkennen" }).click();
  await page.getByText(waitFor).first().waitFor();
};

const demoPage = (cookiesMissing: boolean) => async (page: Page) => {
  const response = demoStartPage("/today", { cookiesMissing });
  const body = await response.text();
  await page.route("**/__demo-start", (route) =>
    route.fulfill({ body, headers: Object.fromEntries(response.headers) }),
  );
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
  state("auth", "login-deleted", "/login?deleted=1"),
  // The demo page only exists in demo mode, so the response is served to the browser directly.
  state("auth", "demo-start", "/__demo-start", { prepare: demoPage(false) }),
  state("auth", "demo-cookies", "/__demo-start", { prepare: demoPage(true) }),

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
      ["8-review", "Dein Tag ist bereit"],
    ] as const
  ).map(([name, heading]) =>
    state("onboarding", name, "/onboarding", { user: "fresh", act: onboardingStep(heading), fullPage: true }),
  ),
  state("onboarding", "6-calories-own", "/onboarding", {
    user: "fresh",
    act: onboardingStep("Dein Kalorienziel", (page) =>
      page.getByRole("textbox", { name: "Eigenes Kalorienziel" }).fill("1200"),
    ),
    fullPage: true,
  }),
  state("onboarding", "7-macros-percent", "/onboarding", {
    user: "fresh",
    act: onboardingStep("Makros", (page) => page.getByRole("radio", { name: "Prozent" }).click()),
    fullPage: true,
  }),

  // Validation and the guards against a deficit for minors and underweight
  ...(
    [
      ["body-missing", onboardingBody(null, (page) => page.getByRole("button", { name: "Weiter" }).click())],
      ["body-age", onboardingBody({ birthDate: "2018-01-01", height: "174", weight: "78" })],
      ["minor-body", onboardingBody(MINOR)],
      ["minor-calories", onboardingBody(MINOR, onwards("Dein Kalorienziel"))],
      ["underweight-body", onboardingBody(UNDERWEIGHT)],
      ["underweight-calories", onboardingBody(UNDERWEIGHT, onwards("Dein Kalorienziel"))],
      [
        "target-underweight",
        onboardingStep("Zielgewicht & Tempo", (page) =>
          page.getByRole("textbox", { name: "Zielgewicht" }).fill("50"),
        ),
      ],
    ] as const
  ).map(([name, act]) => state("onboarding", name, "/onboarding", { user: "fresh", act, fullPage: true })),

  // Today and diary, one per kind of day
  ...(["empty", "tiny", "partial", "active", "full", "over", "many", "long", "demo"] as const).flatMap(
    (user) => [state("today", user, "/today", { user }), state("diary", user, `/diary/${today}`, { user })],
  ),
  state("today", "focus", "/today", { user: "partial", act: tabs(4) }),
  state("diary", "past-day", `/diary/${addDays(today, -2)}`, { user: "many" }),
  state("diary", "future-day", `/diary/${addDays(today, 2)}`, { user: "partial" }),
  state("diary", "meal-menu", `/diary/${today}`, {
    user: "partial",
    act: button("Optionen für Mittagessen"),
  }),
  state("diary", "entry-menu", `/diary/${today}`, {
    user: "partial",
    act: button("Aktionen für Skyr natur"),
  }),
  state("diary", "move-sheet", `/diary/${today}`, {
    user: "partial",
    act: entryAction("Skyr natur", "Verschieben"),
  }),
  state("diary", "copy-sheet", `/diary/${today}`, {
    user: "many",
    act: entryAction("Skyr natur", "Kopieren"),
  }),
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

  state("log", "list-typed", "/log", { user: "partial", act: search("2 eier, banane") }),

  // Text entry: compose, review and everything in between
  state("text", "compose", "/log/text", { user: "partial" }),
  state("text", "review", "/log/text", { user: "partial", act: typeMeal(MEAL_TEXT), fullPage: true }),
  state("text", "review-viewport", "/log/text", { user: "partial", act: typeMeal(MEAL_TEXT) }),
  state("text", "swap", "/log/text", {
    user: "partial",
    fullPage: true,
    act: typeMeal("eine Banane und 200 ml Milch", async (page) => {
      await page
        .getByRole("button", { name: /tauschen$/ })
        .first()
        .click();
    }),
  }),
  state("text", "unmatched-search", "/log/text", {
    user: "partial",
    fullPage: true,
    act: typeMeal("Currywurst", async (page) => {
      await page.getByRole("button", { name: "Selbst suchen" }).click();
      await page
        .getByRole("list", { name: /Suchergebnisse|Ähnliche Treffer/ })
        .first()
        .waitFor();
      await page.waitForResponse((r) => r.url().includes("/api/foods/search"));
    }),
  }),
  state("text", "over", "/log/text", {
    user: "full",
    act: typeMeal("eine Pizza Salami und 100 g Gouda"),
    fullPage: true,
  }),
  state("text", "long-names", "/log/text", {
    user: "long",
    act: typeMeal("Knuspermüsli, Donaudampfschifffahrtsgesellschaftskapitänsfrühstücksplatte"),
    fullPage: true,
  }),
  state("text", "truncated", "/log/text", {
    user: "partial",
    act: typeMeal(Array.from({ length: 28 }, (_, i) => `${i + 1}0 g Apfel`).join(", ")),
  }),
  state("text", "loading", "/log/text", {
    user: "partial",
    prepare: onAction("stall"),
    act: submitText("Wird erkannt"),
  }),
  state("text", "error", "/log/text", {
    user: "partial",
    prepare: onAction("abort"),
    act: submitText("Verbindung fehlgeschlagen"),
  }),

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

  state("food", "portions", (f) => `/log/food/${id(f, "partial", "banana")}`, { user: "partial" }),
  state("food", "invalid-entry", (f) => `/log/food/${id(f, "partial", "food")}?entry=kaputt`, {
    user: "partial",
  }),

  // Barcode scan (headless browsers have no camera: the fallback is what shows)
  state("scan", "default", "/scan", {
    user: "partial",
    act: (page) => page.getByText("Kamera wird gestartet").waitFor({ state: "hidden" }),
    fullPage: true,
  }),
  state("scan", "camera", "/scan", {
    user: "partial",
    // A drawn stand-in for the camera picture, so the viewfinder can be seen at all.
    prepare: async (page) => {
      await page.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 480;
          const context = canvas.getContext("2d")!;
          // No named helpers in here: the script is serialized into the page.
          setInterval(() => {
            context.fillStyle = "#3b403e";
            context.fillRect(0, 0, 640, 480);
            context.fillStyle = "#d9ddda";
            context.fillRect(180, 180, 280, 120);
            context.fillStyle = "#111";
            for (let x = 200; x < 440; x += 11) context.fillRect(x, 195, x % 3 ? 4 : 7, 90);
          }, 100);
          return canvas.captureStream(10);
        };
      });
    },
    act: (page) => page.getByText("Kamera wird gestartet").waitFor({ state: "hidden" }),
  }),
  state("scan", "invalid-code", "/scan", {
    user: "partial",
    act: async (page) => {
      await page.getByRole("textbox", { name: "Barcode" }).fill("123");
      await page.getByRole("button", { name: "Suchen", exact: true }).click();
    },
  }),

  // Progress and weight
  ...(["7d", "30d", "3m", "6m", "1y"] as const).map((range) =>
    state("progress", range, `/progress?range=${range}`, { user: "many" }),
  ),
  state("progress", "demo", "/progress", { user: "demo" }),
  state("progress", "empty", "/progress", { user: "empty" }),
  state("progress", "partial", "/progress", { user: "partial" }),
  state("progress", "protein", "/progress", {
    user: "demo",
    fullPage: true,
    act: (page) => page.getByRole("radio", { name: "Protein" }).click(),
  }),
  state("progress", "chart-focus", "/progress?range=7d", {
    user: "many",
    fullPage: true,
    act: async (page) => {
      await page.locator("[aria-label$='Pfeiltasten wechseln'] button[tabindex='0']").focus();
      await page.keyboard.press("ArrowLeft");
    },
  }),

  // Weekly review
  state("progress", "week-running", `/progress/week/${addDays(today, -2)}`, { user: "many" }),
  state("progress", "week-past", `/progress/week/${addDays(today, -9)}`, { user: "demo" }),
  state("progress", "week-first", `/progress/week/${addDays(today, -9)}`, { user: "partial" }),
  state("progress", "week-empty", `/progress/week/${addDays(today, -16)}`, { user: "empty" }),
  state("progress", "week-new-user", `/progress/week/${addDays(today, -2)}`, { user: "empty" }),
  state("progress", "week-long", `/progress/week/${addDays(today, -2)}`, { user: "long" }),
  state("progress", "week-day-open", `/progress/week/${addDays(today, -9)}`, {
    user: "many",
    fullPage: true,
    act: (page) => page.locator("summary").nth(1).click(),
  }),

  // Expenditure
  state("progress", "energy-suggestion", "/progress/energy", { user: "steady" }),
  state("progress", "energy-derivation", "/progress/energy", {
    user: "demo",
    fullPage: true,
    act: (page) => page.getByText("So rechnet Menta").click(),
  }),
  state("progress", "energy-collecting", "/progress/energy", { user: "partial" }),
  state("progress", "energy-empty", "/progress/energy", { user: "empty" }),
  state("progress", "energy-implausible", "/progress/energy", { user: "implausible" }),
  state("progress", "energy-accepted", "/progress/energy", {
    user: "steady",
    fullPage: true,
    act: async (page) => {
      await page.getByRole("button", { name: "Als Tagesziel übernehmen" }).click();
      await page.getByRole("button", { name: "Rückgängig" }).waitFor();
    },
    restore: async (page) => {
      await page.getByRole("button", { name: "Rückgängig" }).click();
      await page.getByRole("button", { name: "Als Tagesziel übernehmen" }).waitFor();
    },
  }),

  state("weight", "history", "/progress/weight", { user: "many" }),
  state("weight", "chart-focus", "/progress/weight", {
    user: "demo",
    fullPage: true,
    act: async (page) => {
      await page.locator(".recharts-surface[tabindex='0']").focus();
      await page.keyboard.press("ArrowRight");
    },
  }),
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

  state("recipes", "ingredient-amount", "/recipes/new", {
    user: "many",
    act: async (page) => {
      await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("searchbox").fill("haferflocken");
      await dialog
        .getByRole("button", { name: /^Haferflocken/ })
        .first()
        .click();
      await dialog.getByRole("button", { name: "Übernehmen" }).waitFor();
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
  state("settings", "goals-percent", "/settings/goals", {
    user: "partial",
    act: (page) => page.getByRole("radio", { name: "Prozent" }).click(),
    fullPage: true,
  }),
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
