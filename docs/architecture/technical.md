# Technik: Konventionen, Konfiguration, Betrieb

Der Überblick steht in der [Architektur](../ARCHITECTURE.md). Hier stehen die Regeln, die beim Ändern des
Codes gelten.

## Schichten & Abhängigkeitsregeln

| Verzeichnis      | Inhalt                                     | Darf nicht importieren                         |
| ---------------- | ------------------------------------------ | ---------------------------------------------- |
| `src/domain`     | reine Fachlogik                            | Next, React, Datenbank, Server-, App-, UI-Code |
| `src/lib`        | Hilfen für Client und Server               | Datenbank und Server-Code                      |
| `src/components` | UI                                         | Datenbanktreiber (Daten kommen als Props)      |
| `src/server`     | Services, Auth, Datenbank, externe Quellen |                                                |
| `src/app`        | Routen, Server Components, Server Actions  | `createDatabase` (nur `getDb()`)               |

ESLint prüft diese Grenzen (`eslint.config.mjs`). Reine Typimporte sind erlaubt.

## Lesen und Schreiben

- **Lesen:** Server Component, `getServiceContext()`, Service aufrufen.
- **Schreiben:** Server Action mit `"use server"`, Eingabe mit Zod prüfen,
  `return runAction(async () => …)`, danach `revalidatePath()`.
- **Client:** `useAction(action)` liefert `execute`, `isPending` und `fieldErrors`.
- **Route Handler** gibt es nur, wo der Client selbst abruft (Suche, Barcode) oder kein Formular beteiligt ist
  (Auth, Demo, Export, Health).
- **Services** haben die Form `fn(ctx, input)`, schränken jede Abfrage auf `ctx.userId` ein und werfen
  erwartete Fehler als `AppError`.

Server-Daten werden nicht im Client zwischengespeichert; nach einer Änderung rendert Next die betroffenen
Seiten neu.

## Anmeldung

- better-auth mit E-Mail und Passwort, Sitzungen 30 Tage, Verlängerung höchstens einmal am Tag.
- `src/proxy.ts` leitet nur anhand des Cookies um. **Das ist keine Sicherheitsgrenze.** Geprüft wird in
  `requireUser()` und `getServiceContext()` gegen die Datenbank.
- Zum Demo-Modus siehe [ADR 0008](../entscheidungen/0008-demo-anmeldung.md).

## Fehler

`AppError` trägt einen Code und eine deutsche Meldung, die so angezeigt wird.

| Code           | HTTP | Bedeutung                             |
| -------------- | ---: | ------------------------------------- |
| `VALIDATION`   |  400 | ungültige Eingabe, mit Feldfehlern    |
| `UNAUTHORIZED` |  401 | keine Sitzung                         |
| `FORBIDDEN`    |  403 | keine Berechtigung                    |
| `NOT_FOUND`    |  404 | unbekannt oder fremd                  |
| `CONFLICT`     |  409 | Duplikat oder veralteter Stand        |
| `RATE_LIMITED` |  429 | zu viele Anfragen                     |
| `EXTERNAL`     |  502 | externe Quelle nicht erreichbar       |
| `INTERNAL`     |  500 | alles Unerwartete, wird protokolliert |

`runAction` und `toErrorResponse` (`src/lib/result.ts`) übersetzen Fehler. `redirect()` und `notFound()` von
Next werden durchgereicht; wer selbst `try/catch` nutzt, prüft zuerst `isNextControlFlowError`.

## Konfiguration

Alle Variablen werden in `src/lib/env.ts` geprüft. Vorlage: `.env.example`.

| Variable                                         | Standard             | Zweck                                             |
| ------------------------------------------------ | -------------------- | ------------------------------------------------- |
| `DATABASE_URL` (`POSTGRES_URL`)                  | leer, also PGlite    | PostgreSQL-Verbindung                             |
| `DATABASE_SSL_CA`                                | leer                 | CA-Zertifikat im PEM-Format                       |
| `DB_POOL_MAX`                                    | 10                   | Verbindungen je Prozess                           |
| `PGLITE_DATA_DIR`                                | `./.data/pglite`     | Datenverzeichnis von PGlite                       |
| `BETTER_AUTH_SECRET`                             | keiner               | in Produktion Pflicht, mindestens 32 Zeichen      |
| `BETTER_AUTH_URL`, `BETTER_AUTH_TRUSTED_ORIGINS` | leer                 | öffentliche Adresse, weitere erlaubte Ursprünge   |
| `FOOD_EXTERNAL_PROVIDERS_ENABLED`                | `true`               | Abfragen bei Open Food Facts                      |
| `OFF_USER_AGENT`                                 | Platzhalter          | Kennung gegenüber Open Food Facts, bitte anpassen |
| `USDA_API_KEY`                                   | `DEMO_KEY`           | USDA-Provider, zur Laufzeit derzeit ungenutzt     |
| `DEMO_MODE`                                      | `false`              | öffentliche Demo mit gemeinsamem Konto            |
| `DEMO_EMAIL`, `DEMO_PASSWORD`                    | siehe `.env.example` | Zugang des Demo-Kontos                            |
| `LOG_LEVEL`                                      | je nach Umgebung     | Protokollstufe                                    |

## PGlite im Next.js-Runtime

PGlite ist PostgreSQL als WebAssembly im Node-Prozess. Daraus folgen einige Regeln.

| Problem                                                           | Lösung im Projekt                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------- |
| Gebündelt findet PGlite seine WASM- und Erweiterungsdateien nicht | `serverExternalPackages` in `next.config.ts`              |
| Zwei Prozesse auf einem Datenverzeichnis zerstören es             | PID-Sperre `<dataDir>.lock`, der zweite Prozess bricht ab |
| Hot Reload würde neue Instanzen öffnen                            | ein `getDb()`-Singleton auf `globalThis`                  |
| `next build` mit mehreren Workern                                 | Datenbankzugriff erst zur Laufzeit, nie auf Modulebene    |

Praktisch heißt das: den Entwicklungsserver vor `pnpm db:migrate`, `db:seed`, `db:reset` und `start` beenden.
Ein beschädigtes Verzeichnis stellt `pnpm db:reset` neu her (lokale Daten gehen dabei verloren).

## Protokollieren und Formatieren

- `logger` aus `src/lib/logger.ts` statt `console.log`; in Produktion eine JSON-Zeile je Eintrag. Keine
  personenbezogenen Daten (E-Mail, Gewicht, Mahlzeiten).
- Zahlen und Daten nur über `src/lib/format.ts` anzeigen: deutsches Format, geschütztes Leerzeichen vor der
  Einheit, Datumsnamen aus festen Tabellen, damit Server und Browser gleich rendern. Gerundet wird nur für die
  Anzeige.

## Betrieb

- `GET /api/health` antwortet mit `{ ok, db, latencyMs }`, bei Datenbankfehlern mit Status 503.
- `vercel.json` legt die Region `fra1` fest und ruft `/api/health` täglich auf.
- Für mehrere Instanzen PostgreSQL verwenden, siehe [Datenbank](database.md#10-produktion).
- Sicherheitsmaßnahmen: [SECURITY.md](../../SECURITY.md).
