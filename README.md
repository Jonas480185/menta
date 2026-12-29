<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/menta-lockup-dark.svg">
  <img src="public/brand/menta-lockup-light.svg" alt="Menta" height="64">
</picture>

Das Kalorientagebuch, das dir sofort zeigt, was heute noch passt.

[![CI](https://github.com/Jonas480185/menta/actions/workflows/ci.yml/badge.svg)](https://github.com/Jonas480185/menta/actions/workflows/ci.yml)
[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-1FC98E)](LICENSE)

[Lokal starten](#lokal-starten) · [Technik](#unter-der-haube) · [Grenzen](#grenzen) · [Dokumentation](docs/README.md)

</div>

<img src="docs/media/hero.webp" width="100%" alt="Ein Smartphone mit der Seite Heute, 892 kcal übrig. Dahinter steht das Tagesband als Reihe großer Blöcke: Frühstück 498 kcal, Mittagessen 670 kcal, ein Snack und ein gläserner Rest.">

In Menta schreibst du auf, was du gegessen hast, oder scannst die Packung. Ein Balken zeigt, wie viel von deinem
Tagesziel noch übrig ist. Nach ein paar Wochen schätzt die App aus Tagebuch und Gewicht, wie viel du am Tag
verbrauchst.

<img src="docs/media/texteingabe.webp" width="100%" alt="Animation: „200 g Lachs, 150 g Reis und Brokkoli“ wird eingetippt, die App erkennt drei Lebensmittel, nach dem Speichern sind noch 234 kcal übrig.">

**Ein Satz reicht für die ganze Mahlzeit.** Menta zerlegt ihn in Lebensmittel und Mengen. Du prüfst die Liste und speicherst alles auf
einmal. Dahinter steckt kein Sprachmodell, sondern ein fester Parser: gleiche Eingabe, gleiches Ergebnis.

<img src="docs/media/tagesband.webp" width="100%" alt="Drei Tagesbänder aus Blöcken: zwei Mahlzeiten mit 1.020 kcal übrig, ein Tag mit Aktivität und 600 kcal übrig, ein Tag 889 kcal über dem Ziel mit orangem Überstand.">

**Jede Mahlzeit füllt den Balken.** Was frei bleibt, ist noch übrig. Bewegung macht ihn
länger, ein Überschuss läuft über die Zielmarke hinaus.

<img src="docs/media/scan.webp" width="100%" alt="Eine gelbe Packung Haferflocken und davor ein Smartphone, das ihren Barcode im Sucher zeigt.">

**Barcode scannen statt tippen.** Der Scan läuft direkt im Browser. Fehlt ihm eine eigene Barcode-Erkennung, übernimmt ein Decoder in
WebAssembly.

<img src="docs/media/auswertung.webp" width="100%" alt="Zwei Smartphones: der geschätzte Verbrauch von 2.880 kcal mit Spanne und der Wochenrückblick mit sieben Tagesbändern.">

**Lerne deinen Verbrauch kennen.** Menta vergleicht, was du isst, mit dem, was die Waage zeigt,
und nennt immer die Spanne dazu. Der Wochenrückblick legt sieben Tage übereinander.

<img src="docs/media/desktop.webp" width="100%" alt="Menta im dunklen Design auf einem Laptop und einem Smartphone.">

**Den ganzen Tag an deiner Seite.** Unterwegs auf dem Handy, zu Hause am Laptop, hell oder dunkel. Am Laptop stehen
Balken, Mahlzeiten und Vorschläge nebeneinander. Außerdem dabei: Vorschläge, was noch ins Budget passt, Rezepte mit Nährwerten je Portion, eigene Lebensmittel,
Ziele je Wochentag, Gewicht, Wasser, Aktivität, Erfolge und ein Export aller Daten.

<sub>Die Displays zeigen echte Screenshots der laufenden App mit erfundenen Beispieldaten. Geräte, Packung und
Kamerabild sind gerendert.</sub>

## Lokal starten

Du brauchst **Node.js 24.15 oder neuer** (auch 22.22.2+ und 26+) und **pnpm**. Einen Datenbankserver brauchst du
nicht, lokal läuft PostgreSQL eingebettet als [PGlite](https://pglite.dev).

```bash
git clone https://github.com/Jonas480185/menta.git
cd menta
pnpm install --frozen-lockfile
cp .env.example .env
pnpm db:seed
pnpm dev
```

Öffne [localhost:3000](http://localhost:3000) und melde dich mit `demo@menta.app` und `menta-demo-2026` an. Das
Demokonto enthält zwölf Wochen Beispieldaten. Alle weiteren Befehle stehen in
[CONTRIBUTING.md](CONTRIBUTING.md).

## Unter der Haube

Next.js 16, React 19, TypeScript strict, Tailwind CSS 4, Drizzle ORM, better-auth und Zod.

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

Die Schichtgrenzen prüft [ESLint](eslint.config.mjs). Mehr dazu in der [Architektur](docs/ARCHITECTURE.md) und
in den [acht Entscheidungen](docs/README.md#architekturentscheidungen).

### Verbrauch schätzen

`Verbrauch = mittlere Aufnahme je Tag − Gewichtstrend × 7700 kcal/kg`

Der Trend kommt aus einer robusten Regression über alle Wägungen, ein Tippfehler verschiebt ihn kaum. Eine
[Simulation](src/domain/energy-balance/energy-balance.test.ts) mit je 600 erfundenen Personen, Waagenrauschen und
12 % fehlenden Tagen zeigt, wie weit die Schätzung danebenliegt:

| Daten   | Medianfehler | Median-Spanne (±) | wahrer Wert in der Spanne |
| ------- | -----------: | ----------------: | ------------------------: |
| 21 Tage |     138 kcal |          382 kcal |                      92 % |
| 28 Tage |      92 kcal |          264 kcal |                      95 % |
| 42 Tage |      53 kcal |          158 kcal |                      95 % |

Das prüft den Umgang mit Rauschen und Lücken, nicht das Modell selbst, und es wurde nicht an Menschen gemessen.
[Herleitung und weitere Szenarien](docs/architecture/energy-balance.md)

### Text verstehen ohne Sprachmodell

Ein [Parser](src/domain/quick-entry/parse.ts) trennt Menge, Einheit und Name. Die
[Zuordnung](src/server/services/quick-entry) sucht erst in deiner Historie, dann in Grundlebensmitteln, dann in der
ganzen Datenbank. Im [Fallkatalog](src/server/services/quick-entry/evaluation-cases.ts) stimmen 68 von 70
Lebensmitteln. Mit dem Katalog wurde auch entwickelt, freie Eingaben treffen also seltener.
[Entscheidung](docs/entscheidungen/0005-texteingabe-ohne-llm.md)

### Alte Tage bleiben, wie sie waren

Jeder Eintrag speichert seine Nährwerte als Kopie, und jeder Tag behält sein damaliges Ziel. Wer später ein
Lebensmittel oder das Ziel ändert, verändert die Vergangenheit nicht.
[Nährwerte](docs/entscheidungen/0001-naehrwert-snapshots.md) ·
[Tagesziele](docs/entscheidungen/0002-eingefrorene-tagesziele.md)

### Qualität

- **1704 Tests** mit Vitest, viele davon gegen eine echte Postgres-Engine, dazu 5 Ende-zu-Ende-Tests.
- **155 Zustände** der Oberfläche rendert `pnpm screens` für die Sichtprüfung, hell und dunkel.
- **Kontraste** der Farben werden gegen WCAG AA getestet, mit dokumentierten Ausnahmen für Datenfarben.
- **Sicherheit:** Content Security Policy mit Nonce, geprüfte Eingaben, Abfragen je Konto.
  [SECURITY.md](SECURITY.md)

## Grenzen

- Kein Zurücksetzen des Passworts, keine Wearables, kein Offline-Betrieb, nur auf Deutsch.
- Nicht auf einem echten iPhone, in Firefox oder mit einem Screenreader getestet. Der Scan wurde in Chrome mit
  simulierter Kamera geprüft.
- Alle Werte sind Schätzungen und keine medizinische Beratung.

## Daten und Lizenzen

17.986 Lebensmittel sind dabei: 9.311 aus [Open Food Facts](https://world.openfoodfacts.org) (ODbL 1.0), 8.229 aus
[USDA FoodData Central](https://fdc.nal.usda.gov) (CC0 1.0) und 446 kuratierte Grundnahrungsmittel mit Werten aus
USDA. Der Code steht unter der [MIT-Lizenz](LICENSE), Hinweise zu fremder Software in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

---

<div align="center">
Entwickelt von <a href="https://github.com/Jonas480185">Jonas Lunkwitz</a>
</div>
