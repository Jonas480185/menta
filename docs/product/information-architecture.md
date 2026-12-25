# Informationsarchitektur

Die vollständige Routenliste steht in der [Architektur](../ARCHITECTURE.md#8-routen).

## Navigation

- **Unter 1024 px:** Leiste unten mit Heute, Tagebuch, Loggen (+), Fortschritt, Profil.
- **Ab 1024 px:** Seitenleiste mit denselben Zielen, dazu Rezepte, Eigene Lebensmittel, Aktivität & Wasser und
  Erfolge.
- Beim Eintragen und Scannen ist die untere Leiste ausgeblendet.
- Datum und Mahlzeit stehen in der Adresse, damit sich eine Ansicht verlinken lässt und der Zurück-Knopf
  funktioniert.

Tastaturkürzel stehen in der App unter `?`.

## Bereiche

| Bereich     | Frage, die er beantwortet             | Inhalt                                                            |
| ----------- | ------------------------------------- | ----------------------------------------------------------------- |
| Heute       | Wie viel ist übrig und wohin ging es? | Tagesband, Makros, „Passt noch“, Wasser, Gewicht, Aktivität, Milo |
| Tagebuch    | Was habe ich an einem Tag gegessen?   | Einträge je Mahlzeit; verschieben, kopieren, löschen              |
| Loggen      | Wie trage ich es ein?                 | Suche, Texteingabe (`/log/text`), Barcode (`/scan`)               |
| Fortschritt | Wie entwickelt es sich?               | Verlauf, Gewicht, Verbrauch, Wochenrückblick                      |
| Profil      | Was gilt für mich?                    | Körperdaten, Ziele, Mahlzeiten, Konto und Datenexport             |

## Zustände

Jede Ansicht berücksichtigt Daten, leer, Laden und Fehler. Leere Zustände erklären, was fehlt, und bieten den
nächsten Schritt an; es gibt keine Beispielzahlen.

Der Status eines Tages gegenüber dem Ziel folgt den Schwellen der
[Nährwertberechnung](../architecture/nutrition-engine.md#3-status-gegenüber-dem-ziel).
