# ADR 0004: Zweistufige Suche mit eigener Rangfolge

Status: angenommen

## Kontext

Der Bestand mischt rund 18.000 Lebensmittel aus drei Quellen mit eigenen Einträgen. Bei Wörtern wie
"Milch" passen tausende Zeilen, und wer "Haferflocken" tippt, meint meist das Grundlebensmittel oder das,
was er zuletzt gegessen hat.

## Entscheidung

1. **SQL** sammelt in begrenzten Teilmengen Kandidaten (exakt, Präfix, Volltext, Trigramm für Tippfehler,
   Marke, eigene Einträge) und bewertet nur diese.
2. **Der Service** sortiert danach in Gruppen: passende eigene Historie (kürzlich, häufig, Favorit),
   dann Grundlebensmittel und eigene Einträge, dann bis zu drei exakte Namen, dann der Rest. Zu den
   Grundlebensmitteln zählen ab vier Buchstaben auch Zusammensetzungen ("Vollmilch" bei "milch"). USDA, Open
   Food Facts und auffällige Datensätze bekommen Abzüge. Treffer mit gleichem Namen, gleicher Marke und
   gleichen gerundeten Kalorien werden zusammengefasst.
3. Erst bei weniger als acht Treffern wird Open Food Facts gefragt, mit 2 Sekunden Zeitlimit und Cache.

## Alternativen

- **Eine Abfrage mit `OR` über alle Kriterien.** Im Benchmark bei 200.000 Zeilen 709 ms für "milch",
  weil alle Treffer bewertet wurden.
- **Externer Suchdienst.** Zusätzliche Infrastruktur und Synchronisation, für die lokale Entwicklung
  ungeeignet.

## Folgen

- Die Laufzeit hängt an den Obergrenzen der Teilmengen, nicht an der Zahl aller Treffer. Schwachstelle sind
  mittelhäufige Wörter ([Benchmark](../architecture/database.md#7-benchmark)).
- Die Rangfolge steckt an zwei Stellen: Gewichte im SQL und Gruppen im Service.

Code: `src/server/db/food-search-sql.ts`, `src/server/services/foods/index.ts`.
