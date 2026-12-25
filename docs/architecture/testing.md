# Teststrategie

| Ebene           | Werkzeug                | Was geprüft wird                                                           |
| --------------- | ----------------------- | -------------------------------------------------------------------------- |
| Fachlogik       | Vitest                  | reine Funktionen in `src/domain`, inklusive Grenzfälle und Rundung         |
| Services und DB | Vitest mit PGlite       | Services, Constraints, Kaskaden und Suche gegen eine echte Postgres-Engine |
| Komponenten     | Vitest, Testing Library | Formulare und Darstellung einzelner Bausteine                              |
| Ende zu Ende    | Playwright              | Kernablauf und Barcode-Scan im Produktions-Build                           |
| Sichtprüfung    | `pnpm screens`          | Screenshots der Seiten, hell und dunkel, mobil und Desktop                 |

## Befehle

```bash
pnpm test                                  # alle Vitest-Tests
pnpm vitest run src/domain/energy-balance  # gezielt
pnpm check                                 # Typen, Lint, Tests, Build
pnpm format                                # Prettier
pnpm test:e2e                              # Playwright
pnpm screens                               # Screenshots nach .shots/
```

## Datenbanktests

`createTestDb()` (`src/test/db.ts`) startet ein PGlite im Arbeitsspeicher und wendet alle Migrationen an.
`createTestUser(db)` und die Funktionen in `src/test/factories.ts` legen Daten an. Üblich ist eine Datenbank
je Testdatei und ein neuer Nutzer je Szenario. Die Tests brauchen weder Netz noch laufenden Server.

Jeder Service sollte mindestens zeigen: den Normalfall, die Ablehnung ungültiger Eingaben und dass fremde
Daten nicht erreichbar sind.

## Prüfungen mit Messwerten

- **Texteingabe:** `services/quick-entry/evaluation.test.ts` verlangt mindestens 90 % richtige Lebensmittel,
  höchstens zwei falsche und mindestens 95 % richtige Mengen. Die Beispiele wurden auch zum Abstimmen benutzt,
  die Werte sind deshalb eine Obergrenze.
- **Energiebilanz:** eine Simulation mit bekanntem Verbrauch prüft Fehler und Abdeckung der Spanne
  ([Energiebilanz](energy-balance.md#simulation)).
- **Farben:** `components/theme/tokens.test.ts` prüft die Kontraste der Design-Tokens.
- **Suche:** `scripts/db/bench-search.ts` misst die Laufzeiten; es ist kein Teil der Testläufe.

## End-to-End-Tests

`playwright.config.ts` startet über `scripts/e2e/server.ts` eine eigene Instanz mit temporärer Datenbank
(Port 3200, änderbar mit `E2E_PORT`; `E2E_BASE_URL` nutzt eine laufende Instanz). Als Gerät dient ein
iPhone-13-Profil auf Chromium, Sprache `de-DE`, Zeitzone Berlin. Ohne installiertes Chrome:
`PLAYWRIGHT_CHANNEL=chromium`.

- `e2e/core-flow.spec.ts`: Registrieren, Onboarding, Lebensmittel eintragen, Portion ändern, Neuladen.
- `e2e/barcode-scan.spec.ts`: Scan mit der Kamera über WebAssembly und per Foto bei verweigerter Kamera,
  jeweils ohne CSP-Verstöße.

## CI

`.github/workflows/ci.yml` prüft in einem Job Abhängigkeiten (`pnpm audit`, Produktion, ab „high“),
Formatierung, Typen, Lint, Tests und Build, in einem zweiten die End-to-End-Tests.
