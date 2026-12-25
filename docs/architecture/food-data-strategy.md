# Lebensmitteldaten

Code: `src/domain/food` (Barcode, Einheiten, Validierung), `src/server/food` (Provider, Normalisierung,
Import), `scripts/food`, Daten in `data/curated` und `data/seed`.

## 1. Kurzfassung

Suche und Tagebuch lesen nur aus der eigenen Tabelle `foods`. Sie wird aus einem eingecheckten Snapshot
befüllt, sodass Setup und Tests ohne Netz und ohne API-Schlüssel laufen. Fehlt etwas, fragt die App Open Food
Facts, speichert das Ergebnis und findet es beim nächsten Mal lokal.

## 2. Quellen

| Quelle                                | Anzahl im Snapshot | Lizenz           | Rolle                                                     |
| ------------------------------------- | -----------------: | ---------------- | --------------------------------------------------------- |
| Kuratierte deutsche Grundlebensmittel |                446 | CC0 (USDA-Werte) | deutsche Namen und übliche Portionen                      |
| USDA Foundation und SR Legacy         |              8.229 | CC0              | generische Lebensmittel mit vielen Nährstoffen (englisch) |
| Open Food Facts, Deutschland          |              9.311 | ODbL             | Markenprodukte mit Barcode                                |

Bewusst nicht enthalten:

- **USDA Branded:** vor allem US-Marken und sehr groß.
- **BLS** (Bundeslebensmittelschlüssel): fachlich naheliegend für Deutschland, die Lizenz für die Weitergabe
  in einer App ist noch nicht geklärt.
- **Kommerzielle APIs:** laufende Kosten, und die Nutzungsbedingungen schränken dauerhaftes Speichern meist
  ein. Das widerspräche dem lokalen Bestand und den [Nährwert-Kopien](../entscheidungen/0001-naehrwert-snapshots.md).

## 3. Import und Validierung

```mermaid
flowchart LR
  R["USDA-CSV, OFF-Daten, kuratierte JSON"] --> M["Mapping auf NormalizedFood"]
  M --> V["Prüfen und kennzeichnen"]
  V --> D["Dubletten entfernen"]
  D --> S["Snapshot data/seed"]
  S --> DB[("foods")]
  L["Open Food Facts zur Laufzeit"] --> M
  V --> DB
```

Verworfen werden Datensätze ohne Namen oder Nährwerte, mit negativen Werten, mehr als 900 kcal je 100 g
(plus 1 %), einer Makrosumme über 102 g je 100 g (150 g je 100 ml), mehr als 40 g Natrium oder ungültigem
Barcode (`VALIDATION_LIMITS`).

Gekennzeichnet (nicht verworfen) wird zum Beispiel, wenn die Kalorien um mehr als 20 kcal und 20 % von den
Makros abweichen oder Zucker die Kohlenhydrate übersteigt. Daraus entsteht die Datenqualität `verified`
(kuratiert und unauffällig), `complete`, `partial` oder `suspect`. Die Suche stuft `suspect` herab.

Dubletten:

- Identität ist `(source, source_id)`; ein erneuter Import aktualisiert.
- Bei gleichem Barcode aus zwei Quellen bleibt der vollständigere Datensatz aktiv, der andere wird
  archiviert, nicht gelöscht.
- Ältere Daten überschreiben neuere nicht (`fetched_at`).
- Portionen behalten ihre IDs, damit Einträge und zuletzt genutzte Portionen gültig bleiben.

## 4. Kuratierte Liste

`data/curated/generic-foods.de.json` enthält deutsche Namen, Kategorie, Portionen und die `fdcId` des
passenden USDA-Lebensmittels. Die Nährwerte stehen nicht in der Datei, sondern werden beim Import aus den
USDA-Daten übernommen. Es sind also US-Referenzwerte, die von deutschen Produkten abweichen können (zum
Beispiel beim Fettgehalt von Milch).

## 5. Befehle

```bash
pnpm db:seed                                              # lädt den Snapshot
pnpm exec tsx scripts/food/import-usda.ts --dry-run
pnpm exec tsx scripts/food/import-curated.ts --dry-run
pnpm exec tsx scripts/food/import-off.ts --fetch --dry-run
pnpm exec tsx scripts/food/build-seed-snapshot.ts         # Snapshot neu bauen
```

Stände, Größen und Prüfsummen stehen in `data/seed/manifest.json`.

## 6. Live-Abfragen

| Anlass                                   | Abfrage                  | Zwischenspeicher                    |
| ---------------------------------------- | ------------------------ | ----------------------------------- |
| Unbekannter Barcode                      | OFF-Produkt-API          | 30 Tage, 1 Tag bei „nicht gefunden“ |
| Suche mit weniger als 8 lokalen Treffern | OFF-Suche, höchstens 2 s | 7 Tage, 1 Tag ohne Ergebnis         |

Abrufe laufen mit Zeitlimit, Wiederholungen und Ratenbegrenzung je Endpunkt
(`src/server/food/providers/config.ts`). `FOOD_EXTERNAL_PROVIDERS_ENABLED=false` schaltet sie ab,
`OFF_USER_AGENT` sollte die eigene Installation benennen. Ein USDA-Provider ist vorhanden, wird zur Laufzeit
aber nicht verwendet.

## 7. Aktualisierung

`isFoodStale` (`src/domain/food/refresh.ts`) sieht für OFF-Produkte 30 Tage vor. **Ein automatisches
Nachladen ist noch nicht umgesetzt**, die Funktion wird nirgends aufgerufen. USDA-Daten und kuratierte
Einträge ändern sich nur über einen neuen Snapshot. Vergangene Tagebucheinträge ändern sich in keinem Fall.

## 8. Lizenzen und Quellenangabe

- **Open Food Facts:** Datenbank unter ODbL 1.0, Inhalte unter Database Contents License, Produktbilder unter
  CC BY-SA 3.0. Wird eine abgeleitete Datenbank veröffentlicht, muss sie ebenfalls unter ODbL stehen.
- **USDA FoodData Central:** gemeinfrei (CC0), Zitierung erbeten.

Die Oberfläche nennt die Quellen in der Suche und beim Eintragen eines OFF-Produkts. Vollständige Angaben:
[`data/seed/README.md`](../../data/seed/README.md).

## 9. Größerer Bestand

`import-off.ts --file=<OFF-JSONL-Export>` liest den vollständigen OFF-Export zeilenweise und kann nach Land
filtern. Die Suche wurde mit bis zu einer Million Zeilen gemessen, siehe
[Datenbank](database.md#7-benchmark).
