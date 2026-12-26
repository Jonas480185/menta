# Mitwirken

Fehlerberichte, Vorschläge und Pull Requests sind willkommen. Sicherheitslücken bitte nicht als Issue melden,
sondern nach [SECURITY.md](SECURITY.md).

## Einrichten

Voraussetzungen: Node.js 24.15 oder neuer (auch 22.22.2+ und 26+, CI nutzt 24) und pnpm in der
Version aus `package.json`.

```bash
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm dev
```

Ohne `DATABASE_URL` läuft die Datenbank als PGlite in `.data/`. Vor `db:*`-Befehlen den Entwicklungsserver
beenden, weil nur ein Prozess auf das Datenverzeichnis zugreifen darf.

## Befehle

| Befehl          | Zweck                                                        |
| --------------- | ------------------------------------------------------------ |
| `pnpm check`    | Typprüfung, Lint, Tests und Produktionsbuild                 |
| `pnpm test:e2e` | Playwright mit eigenem Server und temporärer Datenbank       |
| `pnpm screens`  | alle Zustände der Oberfläche hell und dunkel als Screenshots |
| `pnpm media`    | die Bilder des README neu erzeugen                           |
| `pnpm db:reset` | lokale Datenbank löschen und neu anlegen                     |

`test:e2e`, `screens` und `media` nutzen das installierte Google Chrome. Ohne Chrome:
`pnpm exec playwright install chromium` und `PLAYWRIGHT_CHANNEL=chromium`.

## Hosten

Für eine gehostete Instanz braucht es PostgreSQL ab Version 14 mit `pg_trgm` und `unaccent`,
`DATABASE_URL` und `BETTER_AUTH_SECRET`. Alle Variablen stehen in [.env.example](.env.example).

## Vor dem Pull Request

```bash
pnpm format
pnpm check       # Typen, Lint, Tests, Build
pnpm test:e2e    # bei Änderungen an Anmeldung, Eintragen oder Scanner
```

## Regeln

- Schichten und Konventionen: [docs/architecture/technical.md](docs/architecture/technical.md).
- Fachlogik gehört nach `src/domain` und bekommt Unit-Tests; siehe
  [Teststrategie](docs/architecture/testing.md).
- Commits klein halten, Nachrichten auf Englisch nach Conventional Commits (`fix(search): …`).
- Kommentare im Code auf Englisch, sie erklären das Warum.
- Texte in der Oberfläche auf Deutsch nach [Stimme und Ton](docs/brand/voice-and-tone.md).
- UI mit den vorhandenen Tokens und Komponenten ([Design-System](docs/design/design-system.md)), geprüft in
  hell und dunkel und auf schmalen Bildschirmen.
- Schemaänderungen mit erzeugter Migration ([Datenbank](docs/architecture/database.md#9-migrationen)).
- Neue Abhängigkeiten nur, wenn sie nötig sind.
- Wenn sich Verhalten ändert: Dokumentation und [CHANGELOG.md](CHANGELOG.md) mitpflegen.
