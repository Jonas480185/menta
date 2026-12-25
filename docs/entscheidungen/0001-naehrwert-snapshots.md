# ADR 0001: Nährwerte werden beim Loggen als Kopie gespeichert

Status: angenommen

## Kontext

Lebensmittel ändern sich: Nutzer bearbeiten eigene Produkte und Rezepte, Importe aktualisieren
Datensätze, Einträge werden archiviert oder gelöscht. Was gestern gegessen wurde, darf sich dadurch
nicht ändern.

## Entscheidung

`meal_entries` speichert Name, Marke, Portionsbezeichnung, Gramm und alle Nährwerte als Kopie.
`food_id`, `serving_id` und `recipe_id` sind nur Verweise und werden beim Löschen auf `NULL` gesetzt.
Die Kopie wird nur neu berechnet, wenn sich Portion oder Menge ändern. Verschieben auf einen anderen Tag
oder eine andere Mahlzeit und Kopieren übernehmen die Werte unverändert. Ist das Lebensmittel oder die
Portion inzwischen gelöscht, wird die vorhandene Kopie proportional skaliert.

## Alternativen

- **Beim Lesen aus `foods` berechnen.** Weniger Daten, aber jede Korrektur würde alte Tage verändern und
  gelöschte Lebensmittel würden Lücken reißen.
- **Lebensmittel versionieren.** Exakt, aber aufwendiger in Schema, Import und Suche.

## Folgen

- Alte Tage bleiben stabil, Tagessummen sind eine einfache Summe über die Einträge.
- Eine Korrektur am Lebensmittel wirkt nicht rückwirkend. Wer alte Einträge korrigieren will, bearbeitet sie.
- Rezepte werden bei Änderung einer Zutat neu berechnet, bereits geloggte Portionen nicht.

Code: `src/server/services/logging/index.ts`, Test: `src/server/services/logging/entry-integrity.test.ts`.
