# Energiebilanz: Verbrauch aus Tagebuch und Gewicht

Die [Kalorienlogik](calorie-engine.md) sagt den Verbrauch aus Körperdaten und gewählter Aktivität voraus.
Dieses Modul schätzt ihn aus dem, was tatsächlich eingetragen und gewogen wurde.

Code: `src/domain/energy-balance`, `src/server/services/energy-balance`, Server Action in
`src/app/(app)/progress/expenditure-actions.ts`.

## Prinzip

```
Verbrauch = mittlere Aufnahme je Tag − gespeicherte Energie je Tag
gespeicherte Energie je Tag = Gewichtstrend (kg je Tag) × 7700 kcal je kg
```

Wer abnimmt, hat eine negative gespeicherte Energie, der Verbrauch liegt also über der Aufnahme.

## Welche Daten zählen

- **Fenster:** bis zu 42 Tage vor heute, für Aufnahme und Gewicht gleich. Es beginnt beim frühesten
  Eintragstag, ab dem 14 nutzbare Tage und 70 % Abdeckung erreicht werden. Eine alte, lückenhafte Phase
  blockiert so keine gut geführte neuere.
- **Die heutige Aufnahme zählt nicht**, der Tag läuft noch. Die heutige Wägung zählt.
- **Unvollständige Tage zählen nicht:** unter 600 kcal oder unter der Hälfte des eigenen Median-Tages.

## Mindestdaten

| Anforderung                     | Wert              |
| ------------------------------- | ----------------- |
| Nutzbare Tagebuchtage           | 14                |
| Abdeckung des Fensters          | 70 %              |
| Wägungen                        | 6                 |
| Abstand erste bis letzte Wägung | 14 Tage           |
| Alter der letzten Wägung        | höchstens 10 Tage |

Sonst ist das Ergebnis `insufficient` und nennt, was fehlt. Ein Ergebnis unter 900 oder über 6000 kcal gilt
als `implausible`.

## Trend und Spanne

Die Gewichtssteigung wird mit einem Huber-M-Schätzer (Huber 1964, k = 1,345) direkt auf den Wägungen
berechnet, nicht auf einer geglätteten Kurve: Glätten würde die Streuung verstecken, aus der der
Standardfehler entsteht.

Die Spanne ist ein 90-%-Intervall (Student-t) aus drei Teilen, quadratisch addiert:

1. **Trend:** Standardfehler der Steigung, verbreitert um die Autokorrelation (Wasserhaushalt), mindestens
   mit ρ = 0,3.
2. **Nicht eingetragene Tage:** Standardfehler der mittleren Aufnahme mit Endlichkeitskorrektur.
3. **Energiedichte:** 15 % der gespeicherten Energie.

Die Spanne ist nie schmaler als ±100 kcal.

## Simulation

`energy-balance.test.ts` simuliert Personen mit bekanntem Verbrauch (1800 bis 3400 kcal), mit 250 kcal
Streuung der Aufnahme, korreliertem Waagenrauschen (0,5 kg, ρ 0,4), gelegentlichen Ausreißern und 12 %
fehlenden Tagen. Für 600 Personen je Szenario ergaben sich:

| Szenario                          | Medianfehler | 90. Perzentil | Median-Spanne (±) | Wahrheit in der Spanne |
| --------------------------------- | -----------: | ------------: | ----------------: | ---------------------: |
| 42 Tage                           |           53 |           130 |               158 |                   95 % |
| 28 Tage                           |           92 |           226 |               264 |                   95 % |
| 21 Tage                           |          138 |           348 |               382 |                   92 % |
| Wiegen jeden dritten Tag          |           64 |           179 |               200 |                   92 % |
| Verrauschte Waage (0,8 kg, ρ 0,6) |          102 |           242 |               254 |                   92 % |
| 25 % fehlende Tage                |           59 |           148 |               164 |                   95 % |

Die Verzerrung liegt unter 10 kcal. Alle Werte in kcal je Tag. Der Test hält die Tabelle als Snapshot fest
und schlägt fehl, wenn sich ein Wert ändert. Die simulierten Personen folgen demselben Energiemodell wie der
Schätzer (7700 kcal/kg): Die Zahlen beschreiben den Umgang mit Rauschen und Lücken unter diesen Annahmen,
nicht die Genauigkeit bei echten Personen.

## Zielvorschlag

`suggestTarget` setzt den gemessenen Verbrauch in `computeCalorieTarget` ein, mit demselben Tempo, Deckel und
derselben Untergrenze wie das Formelziel. Zusätzlich liegt der Vorschlag nie unter dem Mindestwert nach
Geschlecht und beim Abnehmen nie unter der Untergrenze der Formel: Ein niedriger Messwert ist oft ein Zeichen
für unvollständiges Eintragen.

Kein Vorschlag bei:

| `reason`               | Bedeutung                                     |
| ---------------------- | --------------------------------------------- |
| `no_estimate`          | zu wenig oder unplausible Daten               |
| `profile_incomplete`   | Grundumsatz unbekannt, also keine Untergrenze |
| `no_current_target`    | noch kein Standardprofil                      |
| `range_too_wide`       | Spanne breiter als ±300 kcal                  |
| `difference_too_small` | weniger als 100 kcal Abstand zum Ziel         |

**Aktivität zählt nur einmal.** Im Messwert steckt jedes Training bereits. Werden Aktivitätskalorien zum
Tagesbudget addiert, wird die mittlere eingetragene Aktivität vorher vom Verbrauch abgezogen.

**Übernehmen.** `acceptSuggestedTarget` berechnet den Vorschlag erneut und speichert ihn nur, wenn er noch dem
angezeigten Wert entspricht, sonst `CONFLICT`. Geändert wird das Standardprofil ab heute. Vergangene Tage
bleiben, Tagesprofile behalten ihre Ziele.

## Grenzen

- **7700 kcal/kg** ist eine Faustregel (Wishnofsky, Am J Clin Nutr 1958;6:542-546). Der Energiegehalt einer
  Gewichtsänderung hängt von Fett- und Magermasse und von der Person ab (Forbes, Ann N Y Acad Sci
  2000;904:359-365; Hall, Int J Obes 2008;32:573-576).
- **Wasser und Glykogen:** in den ersten Wochen einer Diät oder nach einer Änderung bei Kohlenhydraten oder
  Salz bewegt sich die Waage schneller als die Energiespeicher.
- **Erfassungsfehler:** Menschen geben eher zu wenig an (Lichtman et al., N Engl J Med 1992;327:1893-1898).
  Bei gleichbleibendem Fehler stimmt das Ziel in den eigenen Einträgen weiterhin, die Verbrauchszahl selbst
  ist aber keine physiologische Messung. Die Spanne deckt das nicht ab.
- Der Verbrauch ändert sich während einer Diät. Das Fenster zeigt die jüngste Vergangenheit.
- Das Ergebnis ist eine Schätzung, keine medizinische Beratung.

Begründung und Alternativen: [ADR 0006](../entscheidungen/0006-energiebilanz-spanne.md).
