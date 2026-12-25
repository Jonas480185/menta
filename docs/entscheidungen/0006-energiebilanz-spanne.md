# ADR 0006: Verbrauchsschätzung aus der Energiebilanz, mit Spanne

Status: angenommen

## Kontext

Formeln für den Grundumsatz mit Aktivitätsfaktor treffen Einzelne oft um einige hundert Kilokalorien
nicht. Tagebuch und Gewichtsverlauf enthalten Information über den tatsächlichen Verbrauch, aber mit
starkem Rauschen.

## Entscheidung

Geschätzt wird `mittlere Zufuhr − Gewichtsänderung je Tag × 7700 kcal/kg`, mit robuster Regression über
die einzelnen Wiegungen. Angezeigt wird eine 90-%-Spanne aus Gewichtsstreuung, fehlenden Tagen und der
Unsicherheit der Energiedichte. Bei zu wenigen Daten gibt es keine Zahl, bei zu breiter Spanne keinen
Vorschlag. Ein Vorschlag wird nur nach Bestätigung übernommen und durchläuft dieselben Grenzen wie ein
berechnetes Ziel.

## Alternativen

- **Nur Formel.** Einfach, aber ohne Bezug zu den eigenen Daten.
- **Punktwert ohne Spanne.** Täuscht eine Genauigkeit vor, die die Daten nicht hergeben.
- **Ziel automatisch anpassen.** Ändert Zahlen, ohne dass der Nutzer es entscheidet.

## Folgen

- Vor der ersten Schätzung sind mindestens zwei Wochen Daten nötig.
- Systematisch zu niedrig erfasste Mahlzeiten verschieben die Schätzung nach unten. Die Spanne deckt das
  nicht ab.
- Die Kennzahlen stammen aus einer Simulation, nicht aus Messungen an Menschen.

Details und Zahlen: [energy-balance.md](../architecture/energy-balance.md).
