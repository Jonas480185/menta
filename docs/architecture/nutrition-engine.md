# Nährwertberechnung

Code: `src/domain/nutrition` (reine Funktionen), `src/server/services/nutrition` (Tage und Ziele).

## 1. Einheiten

- Energie in kcal, Makros in Gramm, Natrium in Milligramm.
- Lebensmittel speichern Werte je 100 g oder je 100 ml.
- Ein Eintrag hat `Gramm = Portionsgewicht × Anzahl`, die Nährwerte sind `je 100 × Gramm / 100`.
- Fehlt Natrium, aber Salz ist bekannt, gilt `Natrium = Salz / 2,5` (Verordnung (EU) Nr. 1169/2011).
- Gerundet wird nur für die Anzeige.

## 2. Unbekannt ist nicht null

Kalorien, Protein, Kohlenhydrate und Fett sind immer Zahlen. Ballaststoffe, Zucker, gesättigte Fettsäuren
und Natrium bleiben `null`, wenn die Quelle nichts angibt. Aus einer fehlenden Angabe wird nie 0.

## 3. Status gegenüber dem Ziel

`STATUS_THRESHOLDS`, als Verhältnis von Verzehr zu Ziel:

| Verhältnis    | Status    |
| ------------- | --------- |
| 0             | `none`    |
| unter 0,90    | `under`   |
| 0,90 bis 1,00 | `near`    |
| 1,00 bis 1,05 | `reached` |
| über 1,05     | `over`    |

Bei Protein und Ballaststoffen ist mehr unproblematisch: ab 100 % gilt `reached`. Das Kalorienbudget eines
Tages ist das Ziel plus angerechnete Aktivität.

## 4. Tagesziele und ihr Stand

Tagessummen werden bei jeder Abfrage aus den Einträgen berechnet und nirgends gespeichert. Gespeichert werden
die **Ziele** eines Tages, in `daily_nutrition`:

- Die Zeile entsteht beim ersten Eintrag des Tages (`ensureDailyNutrition`).
- Heute und künftige Tage folgen Änderungen an Zielen und Profilen (`refreshTargetsFrom`).
- Vergangene Tage mit Zeile bleiben unverändert. Ausnahme ist eine ausdrückliche Zuweisung mit
  `setDayProfile`.
- Tage ohne Zeile werden beim Lesen aus den aktuellen Profilen aufgelöst.

Ob Aktivitätskalorien zum Budget zählen, ist eine Einstellung im Profil und wird nicht je Tag festgehalten.

Begründung: [ADR 0002](../entscheidungen/0002-eingefrorene-tagesziele.md). Die Nährwerte der Einträge sind
ebenfalls Kopien: [ADR 0001](../entscheidungen/0001-naehrwert-snapshots.md).
