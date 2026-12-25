# ADR 0003: PGlite und PostgreSQL mit einem Schema

Status: angenommen

## Kontext

Das Projekt soll ohne installierte Datenbank starten und testbar sein, im Betrieb aber auf PostgreSQL
laufen. Die Suche braucht `pg_trgm` und `unaccent`.

## Entscheidung

Ein Drizzle-Schema und ein Satz Migrationen. Ohne `DATABASE_URL` (oder `POSTGRES_URL`) läuft PGlite,
also PostgreSQL als WebAssembly im Node-Prozess, mit Daten unter `PGLITE_DATA_DIR`. Sonst wird
`node-postgres` mit einem Pool verwendet. Tests nutzen PGlite im Arbeitsspeicher.

## Alternativen

- **SQLite lokal, PostgreSQL in Produktion.** Zwei Dialekte, keine `pg_trgm`-Suche in Tests.
- **PostgreSQL per Docker.** Entspricht der Produktion, setzt aber Docker für jeden Start und Testlauf voraus.

## Folgen

- `pnpm dev` und `pnpm test` brauchen keinen Datenbankserver. Datenbanktests prüfen echtes SQL samt
  Constraints und Indizes.
- PGlite erlaubt nur einen Prozess je Datenverzeichnis. Eine PID-Sperrdatei meldet den Konflikt. Vor
  `pnpm db:migrate` oder `pnpm db:seed` muss der Dev-Server beendet werden.
- PGlite ist einfädig. Laufzeitmessungen lassen sich nicht auf einen PostgreSQL-Server übertragen.

Code: `src/server/db/client.ts`, `next.config.ts`.
