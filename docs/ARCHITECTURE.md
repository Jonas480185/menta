# Architektur

Menta ist eine einzelne Next.js-Anwendung (App Router, React, TypeScript strict) mit Drizzle ORM.
Lokal und in Tests läuft die Datenbank als PGlite im Prozess, im gehosteten Betrieb als PostgreSQL.
Anmeldung über better-auth, Validierung mit Zod, Tests mit Vitest und Playwright.

## 1. Schichten

```mermaid
flowchart TD
  subgraph client["Browser"]
    CC["Client-Komponenten<br/>src/components"]
  end
  subgraph server["Next.js-Server"]
    APP["Seiten, Server Actions, Route Handler<br/>src/app"]
    SVC["Services<br/>src/server/services"]
    INT["Auth, Food-Provider, Integrationen<br/>src/server"]
  end
  DOM["Fachlogik ohne Framework und Datenbank<br/>src/domain"]
  DB[("PGlite oder PostgreSQL<br/>src/server/db")]
  OFF["Open Food Facts"]

  CC -->|"Server Action"| APP
  APP --> SVC
  APP --> INT
  SVC --> DB
  SVC --> INT
  INT --> OFF
  SVC --> DOM
  CC --> DOM
```

| Schicht          | Aufgabe                                                         | Regel                                          |
| ---------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| `src/domain`     | Rechnen, Parsen, Bewerten: Kalorien, Makros, Trend, Texteingabe | Keine Importe aus Next, React oder Datenbank   |
| `src/server`     | Datenbank, Services, Auth, externe Anbieter                     | Services sind `fn(ctx, input)`                 |
| `src/app`        | Seiten (Server Components), Actions, API-Routen                 | Liest Daten über Services                      |
| `src/components` | Oberfläche                                                      | Importiert keine Server-Module (Typen erlaubt) |
| `src/lib`        | Gemeinsame Hilfen: Datum, Format, Fehler, Env                   |                                                |

Die Importgrenzen prüft ESLint (`eslint.config.mjs`).

Jeder Service bekommt einen `ServiceContext { db, userId, timezone }` und grenzt alle Abfragen auf
`userId` ein. Erwartete Fehler sind `AppError` mit deutscher Meldung.

## 2. Weg eines Tagebucheintrags

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as Server Action
  participant L as Logging-Service
  participant N as Nutrition-Service
  participant D as Datenbank

  U->>A: Lebensmittel, Portion, Menge, Mahlzeit, Datum
  A->>A: Sitzung prüfen, Eingabe mit Zod prüfen
  A->>L: addEntry(ctx, input)
  L->>D: Lebensmittel, Portion, Mahlzeit laden
  L->>L: Gramm = Portionsgramm x Menge, Nährwerte skalieren
  L->>D: meal_entries mit Nährwertkopie speichern
  L->>N: ensureDailyNutrition(ctx, Datum)
  N->>D: Tagesziel festhalten, falls noch keine Zeile
  A-->>U: ActionResult, Seiten werden neu geladen
```

Beim Lesen werden die Tagessummen aus den Einträgen berechnet. Sie werden nirgends gespeichert.
Siehe [ADR 0001](entscheidungen/0001-naehrwert-snapshots.md) und
[ADR 0002](entscheidungen/0002-eingefrorene-tagesziele.md).

## 3. Datenmodell (Kern)

```mermaid
erDiagram
  user ||--o| user_profiles : hat
  user ||--o{ meals : konfiguriert
  user ||--o{ goal_profiles : setzt
  user ||--o{ meal_entries : loggt
  user ||--o{ daily_nutrition : "Ziel je Tag"
  user ||--o{ weight_entries : wiegt
  meals ||--o{ meal_entries : gruppiert
  foods ||--o{ food_servings : hat
  foods |o--o{ meal_entries : "Vorlage für"
  recipes ||--o{ recipe_ingredients : besteht_aus
  foods ||--o{ recipe_ingredients : "Zutat in"
  recipes |o--o| foods : "erscheint als"
  goal_profiles |o--o{ daily_nutrition : "Quelle von"

  meal_entries {
    date date
    double quantity
    double grams
    double kcal "Kopie"
    double protein_g "Kopie"
  }
  daily_nutrition {
    date date
    int target_calories
    bool profile_overridden
  }
  foods {
    text source "usda, off, curated, user, recipe"
    text visibility
    text barcode
  }
```

Die Typen im Diagramm sind vereinfacht. Maßgeblich ist `src/server/db/schema`.
Details: [Datenbank und Suche](architecture/database.md).

## 4. Fachlogik

| Bereich                 | Dokument                                                          |
| ----------------------- | ----------------------------------------------------------------- |
| Kalorienziel            | [calorie-engine.md](architecture/calorie-engine.md)               |
| Makros und Tagesprofile | [macro-engine.md](architecture/macro-engine.md)                   |
| Summen und Tagesstand   | [nutrition-engine.md](architecture/nutrition-engine.md)           |
| Geschätzter Verbrauch   | [energy-balance.md](architecture/energy-balance.md)               |
| Aktivität und Wasser    | [activity-integrations.md](architecture/activity-integrations.md) |
| Lebensmittel und Suche  | [food-data-strategy.md](architecture/food-data-strategy.md)       |
| Tests                   | [testing.md](architecture/testing.md)                             |

## 5. Weitere Funktionen

- **Texteingabe** ("2 Eier, ein Brot mit Butter"): fester Parser in `src/domain/quick-entry`, Zuordnung über
  die vorhandene Suche ([ADR 0005](entscheidungen/0005-texteingabe-ohne-llm.md)).
- **Passt noch**: schlägt aus Lebensmitteln und Rezepten, die der Nutzer schon isst, Portionen vor, die in
  die restlichen Kalorien passen (`src/domain/suggestions`).
- **Wochenrückblick**: Woche ab Montag mit Vergleich zur Vorwoche (`src/domain/weekly-review`).
- **Gewichtstrend**: 7-Tage-Mittel und exponentielle Glättung (`src/domain/weight/trend.ts`).
- **Barcode-Scan**: nativer `BarcodeDetector` oder ZXing als WebAssembly
  ([ADR 0007](entscheidungen/0007-wasm-scanner-und-csp.md)).

## 6. Sicherheit

- Sitzungen als HttpOnly-Cookies. `src/proxy.ts` leitet nur anhand des Cookies um. Geprüft wird die Sitzung
  in `src/server/auth/context.ts`. Server Actions lässt der Proxy durch; fehlt ihnen die Sitzung, führen
  sie selbst mit Hinweis und Rücksprungziel zur Anmeldung.
- Content Security Policy mit Nonce je Anfrage (`src/server/security/csp.ts`), weitere Header in
  `next.config.ts`.
- Private Lebensmittel und Rezepte sind nur für ihren Besitzer sichtbar, auch über den Barcode.

Meldeweg für Schwachstellen: [SECURITY.md](../SECURITY.md).

## 7. Betrieb

Konfiguration ausschließlich über Umgebungsvariablen (`src/lib/env.ts`, Vorlage `.env.example`).
`GET /api/health` prüft die Datenbankverbindung. Einzelheiten: [technical.md](architecture/technical.md).

## 8. Routen

| Route                                                             | Inhalt                                   |
| ----------------------------------------------------------------- | ---------------------------------------- |
| `/`                                                               | Weiterleitung                            |
| `/login`, `/signup`, `/session-expired`, `/onboarding`            | Konto und Einrichtung                    |
| `/today`                                                          | Tagesstand                               |
| `/diary`, `/diary/[date]`                                         | Tagebuch                                 |
| `/log`, `/log/food/[foodId]`, `/log/text`, `/scan`                | Eintragen: Suche, Portion, Text, Barcode |
| `/foods`, `/foods/new`, `/foods/[id]/edit`                        | Eigene Lebensmittel und Favoriten        |
| `/recipes`, `/recipes/new`, `/recipes/[id]`, `/recipes/[id]/edit` | Rezepte                                  |
| `/progress`, `/progress/weight`, `/progress/energy`               | Verlauf, Gewicht, geschätzter Verbrauch  |
| `/progress/week`, `/progress/week/[weekStart]`                    | Wochenrückblick                          |
| `/activity`, `/achievements`                                      | Aktivität und Wasser, Erfolge            |
| `/settings`, `/settings/{goals,meals,profile,account}`            | Einstellungen                            |
| `/settings/account/export`                                        | Datenexport als JSON                     |
| `/design`, `/design/components`                                   | Komponentenübersicht, nur in Entwicklung |
| `/api/auth/*`, `/api/demo`, `/api/health`                         | Auth, Demo-Anmeldung, Zustandsprüfung    |
| `/api/foods/search`, `/api/foods/barcode/[code]`                  | Suche und Barcode-Abfrage                |
