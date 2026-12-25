# Produkt

Menta ist ein deutschsprachiges Ernährungstagebuch im Browser. Man trägt ein, was man isst, und sieht, was vom
Tag noch übrig ist, wie sich die Woche entwickelt und wohin das Gewicht tendiert. Die App ist für Erwachsene
gedacht, die abnehmen, halten oder zunehmen wollen, ohne sich dafür bewerten zu lassen.

Dazu gehören: Lebensmittelsuche, Barcode-Scan, Texteingabe, eigene Lebensmittel und Rezepte, Kalorien- und
Makroziele mit Tagesprofilen, Gewicht, Wasser, Aktivität, Auswertungen, Wochenrückblick und Erfolge. Milo, das
Maskottchen, gibt kurze Hinweise.

Nicht dazu gehören: Anbindungen an Geräte, Offline-Betrieb, soziale Funktionen, Essensplanung, weitere
Sprachen, E-Mail-Funktionen und Sprachmodelle.

## Prinzipien

Die Reihenfolge entscheidet bei Zielkonflikten.

1. **Eintragen geht schnell.** Zuletzt und häufig Gegessenes steht vorn, die letzte Portion ist vorausgewählt,
   Löschen lässt sich rückgängig machen statt vorher nachzufragen.
2. **Die Zahlen stimmen.** Unbekannt wird nicht als 0 gezählt, vergangene Tage ändern sich nicht, Schätzungen
   heißen Schätzungen und haben, wo möglich, eine Spanne.
3. **Keine Bewertung.** Essen ist nicht gut oder schlecht. Über dem Ziel zu sein ist eine Information, keine
   Warnung. Es gibt kein Lob dafür, weniger zu essen.
4. **Vorsicht bei Gesundheit.** Kein Ziel wird unter der Untergrenze empfohlen, unter 18 Jahren und bei
   Untergewicht kein Defizit geplant, keine medizinischen Aussagen.
5. **Zugänglich.** Hell und dunkel, mobil zuerst, Bedienung per Tastatur, große Berührungsflächen, weniger
   Bewegung auf Wunsch des Systems. Farbe trägt nie allein eine Bedeutung.
6. **Milo nur mit Anlass.** Er erklärt, erinnert oder gratuliert und lässt sich ausblenden.

Regeln für Texte: [Stimme und Ton](../brand/voice-and-tone.md). Aufbau der Oberfläche:
[Informationsarchitektur](information-architecture.md).

## Begriffe

| Begriff    | Bedeutung                                                                                |
| ---------- | ---------------------------------------------------------------------------------------- |
| Eintrag    | ein geloggtes Lebensmittel mit Menge und kopierten Nährwerten                            |
| Mahlzeit   | frei benennbarer Abschnitt des Tages, anfangs Frühstück, Mittagessen, Abendessen, Snacks |
| Zielprofil | Kalorien- und Makroziel; eines ist der Standard                                          |
| Tagesband  | der Balken, der das Tagesbudget und seine Mahlzeiten zeigt                               |
| Passt noch | Vorschläge aus den eigenen Lebensmitteln für das restliche Budget                        |
| Verbrauch  | aus Tagebuch und Gewicht geschätzter Energieverbrauch                                    |

## Referenzbeispiel

Für Beispielrechnungen in Tests und Dokumenten: männlich, 33 Jahre, 180 cm, 84 kg, moderat aktiv, Ziel
Abnehmen mit Tempo „Moderat“. Mit Mifflin-St Jeor ergibt das einen Grundumsatz von 1805 kcal, einen
Erhaltungsbedarf von rund 2798 kcal und ein Tagesziel von 2300 kcal.
