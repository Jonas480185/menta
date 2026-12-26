# Datenbank und Suche

Code: `src/server/db` (Schema, Verbindung, Such-SQL), `drizzle/` (Migrationen).

## 1. Überblick

Drizzle ORM beschreibt ein Schema für zwei Treiber: eingebettetes PGlite für Entwicklung und Tests,
PostgreSQL über `DATABASE_URL`. Das ER-Diagramm des Kerns steht in der
[Architektur](../ARCHITECTURE.md#3-datenmodell-kern), die Begründung in
[ADR 0003](../entscheidungen/0003-pglite-und-postgres.md).

## 2. Tabellen

| Tabelle                                      | Inhalt und wichtigste Festlegung                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `user`, `session`, `account`, `verification` | Form von better-auth. Alles Nutzereigene hängt per Kaskade an `user.id`                       |
| `user_profiles`                              | Körperdaten und Einstellungen. Das aktuelle Gewicht ist die letzte Wägung, nicht Teil davon   |
| `goal_profiles`                              | Ziele, Wochentage, genau ein aktives Standardprofil; archivieren statt löschen                |
| `daily_nutrition`                            | Ziele je Datum, optional mit ausdrücklich zugewiesenem Profil. Keine Verzehrsummen            |
| `foods`, `food_brands`, `food_servings`      | alle Lebensmittel: Datenbestand, eigene (`source = 'user'`) und Rezepte (`source = 'recipe'`) |
| `recipes`, `recipe_ingredients`              | jedes Rezept besitzt eine private `foods`-Zeile und ist damit such- und loggbar               |
| `meals`, `meal_entries`                      | Mahlzeiten und Einträge; Einträge enthalten eine Kopie der Nährwerte                          |
| `favorite_foods`, `food_usage`               | Favoriten; zuletzt und häufig Genutztes samt letzter Portion                                  |
| `weight_entries`                             | eine Wägung je Tag                                                                            |
| `activities`, `water_entries`                | Training, Schritte, Wasser                                                                    |
| `user_achievements`, `mascot_interactions`   | Erfolge und Verlauf der Milo-Nachrichten                                                      |
| `external_lookup_cache`                      | Zwischenspeicher für Antworten externer Quellen                                               |

## 3. Gespeichert oder berechnet

| Wert                                           | Entscheidung                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Nährwerte, Name und Portion eines Eintrags     | Kopie beim Loggen ([ADR 0001](../entscheidungen/0001-naehrwert-snapshots.md))                     |
| Tagessummen, Serien, Trends, aktuelles Gewicht | bei der Abfrage berechnet                                                                         |
| Tagesziele                                     | in `daily_nutrition` festgehalten ([ADR 0002](../entscheidungen/0002-eingefrorene-tagesziele.md)) |
| Nährwerte eines Rezepts                        | auf der `foods`-Zeile gespeichert, bei Änderungen neu berechnet                                   |
| `foods.popularity`                             | Zähler, weil die Suche ihn im Index braucht                                                       |

## 4. Konventionen

- kcal, Gramm, Milligramm; Lebensmittelwerte je 100 g (`nutrient_basis = 'g'`) oder 100 ml.
- Kalendertage sind `date` in der Zeitzone des Nutzers, Zeitpunkte `timestamptz`.
- Spalten in `snake_case`, TypeScript-Felder in `camelCase`.
- `*_normalized`-Spalten schreibt die Anwendung über `normalizeFoodText()` (Kleinschreibung, Akzente
  entfernt, ß zu ss). `unaccent()` ist nicht `IMMUTABLE` und taugt deshalb nicht für Indexausdrücke.
  Daten und Suchanfragen durchlaufen dieselbe Funktion.

## 5. Integrität

| Löschen von            | Wirkung                                                                           |
| ---------------------- | --------------------------------------------------------------------------------- |
| Nutzer                 | alles Eigene wird mitgelöscht, der öffentliche Bestand bleibt                     |
| Lebensmittel           | Einträge behalten ihre Werte (`food_id` wird `null`); abgelehnt, wenn Rezeptzutat |
| Portion                | Einträge behalten Bezeichnung und Gewicht                                         |
| Mahlzeit mit Einträgen | abgelehnt, Mahlzeiten werden archiviert                                           |
| Zielprofil             | die festgehaltenen Tagesziele bleiben                                             |

Die beiden ablehnenden Fremdschlüssel sind `DEFERRABLE INITIALLY DEFERRED` (`0002_deferred_fks.sql`), weil
die Prüfung sonst je nach Triggerreihenfolge das Löschen eines Nutzers verhindert. In einer Transaktion
meldet sich der Verstoß deshalb erst beim `COMMIT`. `meal_entries (meal_id, user_id)` verweist zusammengesetzt
auf `meals`, ein Eintrag kann also nur in eine Mahlzeit desselben Nutzers zeigen.

`CHECK`-Constraints sichern unter anderem: keine negativen Nährwerte; je 100 g höchstens 100 g je Makro,
105 g Makrosumme und 1000 kcal (je 100 ml das Doppelte); eigene Lebensmittel haben einen Besitzer, der
Datenbestand nie; Gewicht 20 bis 400 kg, Größe 50 bis 300 cm. Strengere Prüfungen (Kalorien gegen Makros)
sind bewusst keine Constraints, weil Quellen verschieden definieren; sie werden als
[Datenqualität](food-data-strategy.md#3-import-und-validierung) gespeichert.

Nicht in SQL geprüft: überlappende Wochentage zweier Zielprofile. Das übernimmt der Service.

## 6. Suche

Code: `src/server/db/food-search-sql.ts` (SQL und Gewichte), `src/server/services/foods` (Sortierung für den
Nutzer). Begründung: [ADR 0004](../entscheidungen/0004-such-ranking.md).

### Stufe 1: begrenzte Kandidaten

Jeder Zweig nutzt einen Index und hat eine Obergrenze, damit der Aufwand nicht mit der Tabelle wächst.

| Zweig                                                                               | Grenze | Index                           |
| ----------------------------------------------------------------------------------- | -----: | ------------------------------- |
| Name exakt                                                                          |     50 | `foods_name_prefix_idx`         |
| Name beginnt mit                                                                    |    100 | `foods_name_prefix_idx`         |
| Volltext mit Wortanfängen                                                           |    300 | `foods_search_vector_idx` (GIN) |
| Trigramm (Tippfehler, Komposita), nur wenn der Volltext weniger als 300 Treffer hat |    300 | `foods_name_trgm_idx`           |
| Marke                                                                               |    100 | `foods_brand_trgm_idx`          |
| eigene Lebensmittel und Rezepte                                                     |   ohne | `foods_owner_idx`               |

Anfragen unter drei Zeichen suchen nur nach Namensanfängen.

### Stufe 2: Bewertung

Summe aus: exakter Name 3, Namensanfang 1,5, `word_similarity` 1, `similarity` 0,5 (bevorzugt kurze Namen),
Markenähnlichkeit 0,3, Volltextrang 1, Beliebtheit (logarithmisch) 0,4, eigenes Lebensmittel 0,5, Qualität
+0,1 (`verified`) oder −0,3 (`suspect`).

### Sortierung im Service

Aus den Treffern wird die Liste für den Nutzer: zuerst Treffer aus der eigenen Historie, die mit der Eingabe
beginnen, dann Grundlebensmittel für Alltagswörter und Eigenes, dann bis zu drei exakte Namen, dann der Rest
(kürzlich genutzt, häufig, Favorit, eigen, Datenbestand). Gleiche Produkte (Name, Marke, gerundete Kalorien)
werden zusammengefasst. Zu `ae`, `oe` und `ue` wird auch die Umlaut-Schreibweise gesucht.

### Fallstricke

- Das Prädikat `visibility = 'public' AND NOT is_archived` muss wörtlich im SQL stehen
  (`PUBLIC_FOODS_PREDICATE`), sonst nutzt der Planer die partiellen Indizes nicht.
- Sortierindizes aufsteigend anlegen: Drizzles `.desc()` erzeugt `DESC NULLS LAST`, was nicht zu
  `ORDER BY x DESC` passt.
- `ORDER BY popularity + 0` in den Trigramm-Zweigen ist Absicht: Es erzwingt den GIN-Index, weil der Planer
  die Kosten von `<%` unterschätzt.
- Bei sehr häufigen Begriffen erscheinen Komposita, die nicht damit beginnen, nur unter den 300
  beliebtesten Volltexttreffern. Weiteres Tippen findet sie.

## 7. Benchmark

`pnpm exec tsx scripts/db/bench-search.ts [--rows=200000] [--runs=20]`

Gemessen am 26. Dezember 2026 mit PGlite 0.5.17 im Arbeitsspeicher auf einem Apple M4 mit 16 GB unter Last.
Werte sind p50 / p95 in Millisekunden aus je 20 Wiederholungen, nur die SQL-Abfrage. Für 200.000 Zeilen steht
die Spanne aus drei Läufen, für 1.000.000 Zeilen ein einzelner Lauf.

| Anfrage                          |    200.000 Zeilen | 1.000.000 Zeilen |
| -------------------------------- | ----------------: | ---------------: |
| haferflocken                     |     19–34 / 31–56 |          24 / 46 |
| milch                            |        6–7 / 6–19 |           8 / 12 |
| joghurt erdbeere                 |     26–27 / 41–46 |          21 / 26 |
| hähnchenbr                       |     24–29 / 53–72 |         50 / 113 |
| haferflokcen (Tippfehler)        |     30–40 / 43–69 |         78 / 161 |
| mueller joghurt                  |     12–14 / 18–28 |          39 / 88 |
| pastinake                        |      9–23 / 14–44 |        121 / 299 |
| ha                               |        3–6 / 3–13 |           7 / 14 |
| Barcode                          | unter 1 / unter 1 |          unter 1 |
| zum Vergleich: `LIKE` ohne Index |   66–79 / 100–114 |        415 / 581 |

Die Werte schwanken von Lauf zu Lauf deutlich und hängen an der Auslastung des Rechners. Bei einer Million
Zeilen sind mittelhäufige Begriffe wie „pastinake“ und Tippfehler die bekannte Schwäche.

Eine einstufige Abfrage (`ODER` über alle Bedingungen, dann sortieren) brauchte für „milch“ bei 200.000
Zeilen 709 ms. Dieser Vergleichswert stammt vom September 2026 (PGlite 0.5.8), das Skript misst ihn nicht.

## 8. Indizes

| Zweck                                   | Indizes                                                                          |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Suche (partiell auf öffentliche Zeilen) | Trigramm auf Name und Marke, Volltext, Namensanfang, Beliebtheit                 |
| eigene Lebensmittel, Barcode, Import    | `foods_owner_idx`, `foods_barcode_idx`, eindeutig `(source, source_id)`          |
| Tagebuch und Auswertungen               | `meal_entries (user_id, date)`, `(user_id, food_id)`                             |
| Ein Wert je Tag                         | `daily_nutrition (user_id, date)`, `weight_entries (user_id, date)`              |
| Fremdschlüssel                          | auf allen Verweisen auf Lebensmittel, Portionen, Rezepte, Profile und Mahlzeiten |

Die maßgebliche Liste ist `src/server/db/schema`.

## 9. Migrationen

- Das Schema wird in `src/server/db/schema` geändert, danach `pnpm db:generate --name=<kurzname>`.
- Generiertes SQL und Snapshots in `drizzle/meta` werden nicht von Hand bearbeitet.
- Eigenes SQL (Erweiterungen, `DEFERRABLE`) kommt in Migrationen aus
  `pnpm exec drizzle-kit generate --custom`. Es steht nicht in den Snapshots und muss bei einem Neuaufbau
  erhalten bleiben.
- Jeder Datenbanktest wendet alle Migrationen an.

## 10. Produktion

- PostgreSQL über `DATABASE_URL`, Verbindungspool mit `DB_POOL_MAX`. `DATABASE_SSL_CA` prüft das Zertifikat
  gegen die CA des Anbieters.
- Die Erweiterungen `pg_trgm` und `unaccent` müssen verfügbar sein. Bei verwalteten Diensten gegebenenfalls
  vorher freischalten.
- Migrationen laufen beim ersten Datenbankzugriff der App oder mit `pnpm db:migrate`.
- Sicherung: Nutzerdaten sind nicht wiederherstellbar, der Lebensmittelbestand lässt sich neu einspielen.
- Nach großen Importen `ANALYZE foods` ausführen.
