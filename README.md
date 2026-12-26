<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/menta-lockup-dark.svg">
  <img src="public/brand/menta-lockup-light.svg" alt="Menta" height="64">
</picture>

Ein deutschsprachiges Ernährungstagebuch als Web-App: Essen erfassen, Tagesbudget sehen und den eigenen
Verbrauch aus Tagebuch und Gewicht schätzen lassen.

[![CI](https://github.com/Jonas480185/menta/actions/workflows/ci.yml/badge.svg)](https://github.com/Jonas480185/menta/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-1FC98E)](LICENSE)

[Funktionen](#was-menta-kann) · [Technik](#drei-teile-genauer) · [Lokal starten](#lokal-starten) ·
[Grenzen](#grenzen) · [Dokumentation](docs/README.md)

</div>

- **[Verbrauch aus Tagebuch und Gewicht geschätzt](#1-verbrauch-schätzen)**, mit 90-%-Spanne. Geprüft in einer
  Simulation, nicht an Menschen.
- **[Deutsche Texteingabe ohne Sprachmodell](#2-texteingabe-ohne-sprachmodell):** 68 von 70 Lebensmitteln
  richtig im Fallkatalog des Repositorys, eine Obergrenze für freie Eingaben.
- **[1701 Tests in Vitest und 5 Ende-zu-Ende-Tests](#qualität)** mit Playwright.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.webp">
  <img src="docs/media/hero-light.webp" width="100%" alt="Drei Ansichten auf dem Smartphone: die Prüfliste der Texteingabe, die Seite Heute mit dem Tagesband und das Tagebuch von gestern">
</picture>

## Was Menta kann

Alle Bilder zeigen die laufende App mit erfundenen Beispieldaten.

### Das Tagesband

Das Kalorienbudget eines Tages ist ein Balken. Jede Mahlzeit ist ein Abschnitt in der Reihenfolge des Tages,
der Rest bleibt frei. Angerechnete Aktivität verlängert das Band, ein Überschuss läuft über die Zielmarke
hinaus. Dieselbe Darstellung kehrt im Tagebuch, im Wochenrückblick und in der Vorschau vor dem Speichern
wieder.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/tagesband-dark.webp">
  <img src="docs/media/tagesband-light.webp" width="100%" alt="Das Tagesband in drei Zuständen: zwei Mahlzeiten, mit angerechneter Aktivität und über dem Ziel">
</picture>

### Als Text eintragen

„200 g Lachs, 150 g Reis und Brokkoli“ wird zu drei Positionen. Vor dem Speichern lassen sich Menge,
Portion und Lebensmittel ändern, danach lässt sich alles mit einem Schritt rückgängig machen.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/texteingabe-dark.webp">
    <img src="docs/media/texteingabe-light.webp" width="320" alt="Animation: ein Satz wird auf der Seite Heute eingetippt, die erkannten Lebensmittel erscheinen als Liste, nach dem Speichern wächst das Tagesband">
  </picture>
</p>

### Passt noch und Barcode

„Passt noch“ schlägt bis zu drei Lebensmittel oder Rezepte vor, die du ohnehin isst und die in das restliche
Budget passen. Der Barcode-Scan funktioniert auch in Browsern ohne eigene Barcode-Erkennung. Das Kamerabild
im Screenshot ist gezeichnet, weil der Aufnahmebrowser keine Kamera hat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/passt-scan-dark.webp">
  <img src="docs/media/passt-scan-light.webp" width="100%" alt="Die Vorschläge unter Passt noch und die Seite zum Scannen eines Barcodes">
</picture>

### Verbrauch und Wochenrückblick

Der Verbrauch wird aus dem eingetragenen Essen und dem Gewichtsverlauf geschätzt, mit Spanne und auf Wunsch
mit neuem Tagesziel. Der Wochenrückblick stellt sieben Tage auf eine Skala und vergleicht mit der Vorwoche.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/auswertung-dark.webp">
  <img src="docs/media/auswertung-light.webp" width="100%" alt="Die Seite Verbrauch mit Schätzwert und Spanne neben dem Wochenrückblick">
</picture>

### Desktop und dunkler Modus

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/desktop-dark.webp">
  <img src="docs/media/desktop-light.webp" width="100%" alt="Die Seite Heute am Desktop mit Seitenleiste, Tagesband und Vorschlägen">
</picture>

Dazu kommen Rezepte mit Nährwerten je Portion, eigene Lebensmittel und Favoriten, Kalorien- und Makroziele
je Wochentag, Gewicht, Wasser, Aktivität und Schritte, Erfolge, ein Datenexport als JSON und das Löschen des
Kontos. Milo, das Maskottchen, meldet sich mit kurzen Hinweisen aus festen Regeln.

## Drei Teile genauer

### 1. Verbrauch schätzen

`Verbrauch = mittlere Aufnahme je Tag − Gewichtstrend × 7700 kcal/kg`

Die Steigung des Gewichts kommt aus einer robusten Regression (Huber) über die einzelnen Wägungen, damit ein
Tippfehler wenig verschiebt. Das Ergebnis ist ein 90-%-Intervall aus der Unsicherheit des Trends, der nicht
eingetragenen Tage und der Energiedichte. Eine Schätzung gibt es erst ab 14 nutzbaren Tagen, 70 % Abdeckung
und 6 Wägungen über mindestens 14 Tage. Ein neues Ziel wird nie unter der Untergrenze der
[Kalorienberechnung](docs/architecture/calorie-engine.md) vorgeschlagen.

Eine [Simulation im Test](src/domain/energy-balance/energy-balance.test.ts) prüft das an je 600 erfundenen
Personen mit bekanntem Verbrauch:

| Daten                    | Medianfehler | 90. Perzentil | wahrer Wert in der Spanne |
| ------------------------ | -----------: | ------------: | ------------------------: |
| 42 Tage                  |      53 kcal |      130 kcal |                      95 % |
| 28 Tage                  |      92 kcal |      226 kcal |                      95 % |
| 21 Tage                  |     138 kcal |      348 kcal |                      92 % |
| Wiegen jeden dritten Tag |      64 kcal |      179 kcal |                      92 % |
| Verrauschte Waage        |     102 kcal |      242 kcal |                      92 % |
| 25 % fehlende Tage       |      59 kcal |      148 kcal |                      95 % |

Die letzten drei Zeilen rechnen mit 42 Tagen. Die simulierten Personen folgen genau dem Energiemodell des
Schätzers (7700 kcal je kg). Die Tabelle prüft also den Umgang mit Rauschen und Lücken, nicht das Modell.

**Grenze:** Die Zahlen gelten nur unter den Annahmen der Simulation, nicht für echte Personen. Wer dauerhaft
zu wenig einträgt, bekommt einen zu niedrigen Verbrauch, und Wasserschwankungen zu Beginn einer Diät
verzerren den Trend. [Herleitung](docs/architecture/energy-balance.md) ·
[Entscheidung](docs/entscheidungen/0006-energiebilanz-spanne.md) ·
[Code](src/domain/energy-balance/estimate.ts)

### 2. Texteingabe ohne Sprachmodell

Ein fester [Parser](src/domain/quick-entry/parse.ts) zerlegt den Satz in Menge, Einheit und Name. Die
[Zuordnung](src/server/services/quick-entry) sucht zuerst in der eigenen Historie, dann in kuratierten
Grundlebensmitteln, dann in der ganzen Datenbank. Angenommene Mengen und Varianten stehen an der Position,
ohne sicheren Treffer bleibt sie offen. Gleiche Eingabe ergibt gleiches Ergebnis, es braucht keinen
API-Schlüssel und kein Text verlässt den Server.

| Messung                                               | Lebensmittel richtig | Menge oder Portion richtig |
| ----------------------------------------------------- | -------------------: | -------------------------: |
| Fallkatalog im Repository, 58 Eingaben, 70 Positionen |              68 / 70 |        64 / 64<sup>1</sup> |
| Einmalige Stichprobe, 30 neue Eingaben, 35 Positionen |              32 / 35 |        30 / 35<sup>2</sup> |

<sup>1</sup> Gezählt nur, wo das Lebensmittel stimmt.
<sup>2</sup> Positionen, bei denen Lebensmittel und Portion stimmen.

Der Fallkatalog wurde beim Entwickeln benutzt, seine Werte sind eine Obergrenze. Die Stichprobe liegt näher am
Alltag, ist aber klein und liegt nicht im Repository. Ihre Zahlen stammen aus dem ersten Lauf ohne
Nachbessern. Die meisten Fehler daraus sind seitdem behoben, der Lauf wurde nicht wiederholt.

**Grenze:** Gerichte wie „Rührei aus 3 Eiern“ werden nicht verstanden, und Text ohne Trennzeichen gilt als
eine Position. [Entscheidung](docs/entscheidungen/0005-texteingabe-ohne-llm.md) ·
[Test](src/server/services/quick-entry/evaluation.test.ts)

### 3. Daten, die sich nicht nachträglich ändern, und eine Suche, die sie findet

- **Nährwerte als Kopie.** Ein Tagebucheintrag speichert Name, Portion und Nährwerte zum Zeitpunkt der
  Erfassung. Wird das Lebensmittel später bearbeitet oder gelöscht, bleibt der alte Tag stehen.
  [Entscheidung](docs/entscheidungen/0001-naehrwert-snapshots.md) ·
  [Test](src/server/services/logging/entry-integrity.test.ts)
- **Eingefrorene Tagesziele.** Ein neues Ziel gilt ab heute, vergangene Tage behalten ihres.
  [Entscheidung](docs/entscheidungen/0002-eingefrorene-tagesziele.md) ·
  [Code](src/server/services/nutrition/targets.ts)
- **Zweistufige Suche.** PostgreSQL sammelt mit Präfix, Volltext und Trigrammen (für Tippfehler) eine
  begrenzte Zahl von Kandidaten, danach ordnet die App: eigene Historie, Grundlebensmittel, exakte Namen,
  Rest. Mit 200.000 erzeugten Zeilen lag der Median der SQL-Abfrage bei allen acht Suchbegriffen des
  [Benchmarks](scripts/db/bench-search.ts) unter 45 ms, das 95. Perzentil unter 80 ms (drei Läufe, PGlite im
  Arbeitsspeicher, Apple M4 unter Last, [Einzelwerte](docs/architecture/database.md#7-benchmark)). Ein Server
  mit echtem PostgreSQL wurde nicht gemessen.
  [Entscheidung](docs/entscheidungen/0004-such-ranking.md) ·
  [SQL](src/server/db/food-search-sql.ts)

## Lokal starten

Voraussetzungen: **Node.js 24.15 oder neuer** (auch 22.22.2+ und 26+) und **pnpm** (Version in
`package.json`). Ein Datenbankserver ist nicht nötig,
lokal läuft PostgreSQL eingebettet als [PGlite](https://pglite.dev).

```bash
git clone https://github.com/Jonas480185/menta.git
cd menta
pnpm install --frozen-lockfile
cp .env.example .env
pnpm db:seed
pnpm dev
```

Danach läuft die App unter [localhost:3000](http://localhost:3000). `pnpm db:seed` legt das Schema, die
Lebensmittel und ein Demokonto mit zwölf Wochen Beispieldaten an: `demo@menta.app` mit dem Passwort
`menta-demo-2026`. Die Daten liegen in `.data/pglite`.

| Befehl          | Zweck                                                        |
| --------------- | ------------------------------------------------------------ |
| `pnpm check`    | Typprüfung, Lint, Tests und Produktionsbuild                 |
| `pnpm test:e2e` | Playwright mit eigenem Server und temporärer Datenbank       |
| `pnpm screens`  | alle Zustände der Oberfläche hell und dunkel als Screenshots |
| `pnpm media`    | die Bilder dieser Seite neu erzeugen                         |
| `pnpm db:reset` | lokale Datenbank löschen und neu anlegen                     |

`test:e2e`, `screens` und `media` nutzen das installierte Google Chrome. Ohne Chrome:
`pnpm exec playwright install chromium` und `PLAYWRIGHT_CHANNEL=chromium`. Für eine gehostete Instanz braucht
es PostgreSQL ab Version 14 mit `pg_trgm` und `unaccent`, `DATABASE_URL` und `BETTER_AUTH_SECRET`. Alle
Variablen stehen in [.env.example](.env.example).

## Aufbau

Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS 4, Drizzle ORM, better-auth, Zod.

```mermaid
flowchart TD
  UI["Seiten und Komponenten<br/>src/app, src/components"]
  Actions["Server Actions und Route Handler<br/>Sitzung prüfen, mit Zod validieren"]
  Services["Services<br/>src/server/services, immer je Nutzer"]
  Domain["Fachlogik<br/>src/domain, ohne Framework und Datenbank"]
  DB[("PostgreSQL oder PGlite<br/>Drizzle")]
  Sources["Open Food Facts und USDA<br/>Import und Barcode-Abfrage"]

  UI --> Actions --> Services --> DB
  UI -->|Server Components lesen| Services
  Services --> Domain
  UI --> Domain
  Sources --> Services
```

Die Schichtgrenzen werden per [ESLint-Regel](eslint.config.mjs) geprüft.
[Architektur](docs/ARCHITECTURE.md) · [alle Entscheidungen](docs/README.md#architekturentscheidungen)

## Qualität

Stand Dezember 2026, lokal gemessen:

- **Tests:** 1701 Vitest-Tests in 118 Dateien, darunter Services und Constraints gegen eine echte
  Postgres-Engine.
- **Ende zu Ende:** 5 Playwright-Tests gegen den Produktionsbuild (Registrierung bis Erfassung,
  Barcode per Kamera und Foto, Tastaturfokus, abgelaufene Sitzung).
- **Sichtprüfung:** `pnpm screens` rendert 155 Zustände, mobil und am Desktop, hell und dunkel.
- **CI:** [Abhängigkeits-Audit, Format, Typen, Lint, Tests, Build und End-to-End](.github/workflows/ci.yml).
  `pnpm audit --prod` meldet derzeit keine bekannten Lücken.
- **Barrierefreiheit:** Die [Farbkontraste der Design-Tokens](src/components/theme/tokens.test.ts) werden
  in beiden Themes gegen WCAG AA getestet, mit dokumentierten Ausnahmen für einzelne Datenfarben. Dazu
  sichtbarer Fokus, beschriftete Diagramme und `prefers-reduced-motion`.
- **Sicherheit:** Jede Abfrage persönlicher Daten ist an die Sitzung gebunden, Eingaben werden mit Zod
  geprüft, die Content Security Policy arbeitet mit einer Nonce je Anfrage. [SECURITY.md](SECURITY.md)

## Grenzen

- Kein Zurücksetzen des Passworts und keine Bestätigung der E-Mail-Adresse.
- Keine Anbindung von Wearables und kein Offline-Betrieb.
- Die Oberfläche gibt es nur auf Deutsch.
- Nicht mit einem Screenreader und nicht auf einem echten iPhone oder in Firefox getestet. Der Scan wurde in
  Chrome mit simulierter Kamera und erzeugten Bildern geprüft.
- Die CSP erlaubt `'wasm-unsafe-eval'` für den Barcode-Decoder
  ([Begründung](docs/entscheidungen/0007-wasm-scanner-und-csp.md)).
- Alle Kalorien- und Verbrauchswerte sind Schätzungen und keine medizinische Beratung.

## Datenquellen und Lizenzen

Der mitgelieferte Bestand umfasst 17.986 Lebensmittel:

| Quelle                                                   | Einträge | Lizenz                              |
| -------------------------------------------------------- | -------: | ----------------------------------- |
| [Open Food Facts](https://world.openfoodfacts.org)       |    9.311 | ODbL 1.0, in der App genannt        |
| [USDA FoodData Central](https://fdc.nal.usda.gov)        |    8.229 | CC0 1.0                             |
| kuratierte deutsche Grundnahrungsmittel (Werte aus USDA) |      446 | CC0 1.0 und eigene Zusammenstellung |

Der Barcode-Decoder basiert auf ZXing-C++ (Apache-2.0), eingebunden über `zxing-wasm` und
`barcode-detector` (beide MIT): [Hinweise zu Software von Dritten](THIRD-PARTY-NOTICES.md). Die Schriften
Inter und Nunito stehen unter der SIL Open Font License. Der Quellcode von Menta steht unter der
[MIT-Lizenz](LICENSE).

---

<div align="center">
Entwickelt von <a href="https://github.com/Jonas480185">Jonas Lunkwitz</a>
</div>
