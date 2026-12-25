# Dokumentation

Menta ist ein deutschsprachiges Ernährungstagebuch: Kalorien, Makros, Gewicht, Rezepte und Barcode-Scan.
Diese Seite führt durch die Dokumente. Setup und Befehle stehen im [README](../README.md) des Repositorys.

## In 5 Minuten

1. [Produkt und Prinzipien](product/README.md): was die App ist und wonach Entscheidungen getroffen werden.
2. [Architektur](ARCHITECTURE.md): Schichten, Weg eines Tagebucheintrags, Datenmodell.

## In 30 Minuten

Zusätzlich:

1. Die [Architekturentscheidungen](#architekturentscheidungen), jeweils mit Alternativen und Folgen.
2. [Kalorienlogik](architecture/calorie-engine.md) und [Energiebilanz](architecture/energy-balance.md):
   wie Ziele und Verbrauch geschätzt werden und wo die Grenzen liegen.
3. [Datenbank und Suche](architecture/database.md) und [Lebensmitteldaten](architecture/food-data-strategy.md).
4. [Teststrategie](architecture/testing.md).

## Architekturentscheidungen

| Nr.                                                    | Entscheidung                                          |
| ------------------------------------------------------ | ----------------------------------------------------- |
| [0001](entscheidungen/0001-naehrwert-snapshots.md)     | Nährwerte werden beim Loggen als Kopie gespeichert    |
| [0002](entscheidungen/0002-eingefrorene-tagesziele.md) | Tagesziele vergangener Tage sind eingefroren          |
| [0003](entscheidungen/0003-pglite-und-postgres.md)     | PGlite und PostgreSQL mit einem Schema                |
| [0004](entscheidungen/0004-such-ranking.md)            | Zweistufige Suche mit eigener Rangfolge               |
| [0005](entscheidungen/0005-texteingabe-ohne-llm.md)    | Texteingabe mit festem Parser statt Sprachmodell      |
| [0006](entscheidungen/0006-energiebilanz-spanne.md)    | Verbrauchsschätzung aus der Energiebilanz, mit Spanne |
| [0007](entscheidungen/0007-wasm-scanner-und-csp.md)    | Barcode-Scanner per WebAssembly unter strenger CSP    |
| [0008](entscheidungen/0008-demo-anmeldung.md)          | Demo-Anmeldung ohne Passwortprüfung                   |

## Alle Themen

| Dokument                                                                       | Inhalt                                             |
| ------------------------------------------------------------------------------ | -------------------------------------------------- |
| [ARCHITECTURE.md](ARCHITECTURE.md)                                             | Überblick, Schichten, Datenmodell, Routen          |
| [architecture/technical.md](architecture/technical.md)                         | Konventionen im Code, Auth, Konfiguration, Betrieb |
| [architecture/calorie-engine.md](architecture/calorie-engine.md)               | Grundumsatz, Bedarf, Kalorienziel, Untergrenzen    |
| [architecture/macro-engine.md](architecture/macro-engine.md)                   | Makroverteilung, Rundung, Tagesprofile             |
| [architecture/nutrition-engine.md](architecture/nutrition-engine.md)           | Skalierung, Summen, Status, Tagesziele             |
| [architecture/energy-balance.md](architecture/energy-balance.md)               | Geschätzter Verbrauch aus Tagebuch und Gewicht     |
| [architecture/food-data-strategy.md](architecture/food-data-strategy.md)       | Quellen, Import, Validierung, Lizenzen             |
| [architecture/database.md](architecture/database.md)                           | Tabellen, Integrität, Suche, Benchmark, Produktion |
| [architecture/activity-integrations.md](architecture/activity-integrations.md) | Aktivität, Schritte, Wasser                        |
| [architecture/testing.md](architecture/testing.md)                             | Unit-, Datenbank- und End-to-End-Tests             |
| [product/information-architecture.md](product/information-architecture.md)     | Navigation und Screens                             |
| [brand/identity.md](brand/identity.md)                                         | Name, Logo, Markenfarben, Milo                     |
| [brand/voice-and-tone.md](brand/voice-and-tone.md)                             | Regeln für Texte in der Oberfläche                 |
| [design/design-system.md](design/design-system.md)                             | Tokens und Komponenten (Englisch)                  |
| [design/visual-language.md](design/visual-language.md)                         | Gestaltungsprinzipien (Englisch)                   |

Weiteres: [Änderungsprotokoll](../CHANGELOG.md), [Mitwirken](../CONTRIBUTING.md), [Sicherheit](../SECURITY.md).
