# Änderungsprotokoll

Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), die Versionen folgen
[Semantic Versioning](https://semver.org/lang/de/).

## [0.2.0] - 2026-12-26

### Hinzugefügt

- Tagesband auf „Heute“ und im Tagebuch: das Tagesbudget als Balken mit allen Mahlzeiten.
- Texteingabe: mehrere Lebensmittel in einem Satz erfassen, prüfen und gemeinsam eintragen.
- „Passt noch“: Vorschläge aus eigenen Lebensmitteln und Rezepten für das restliche Budget.
- Wochenrückblick mit Vergleich zur Vorwoche.
- Geschätzter Verbrauch aus Tagebuch und Gewicht, mit Spanne und optionalem neuen Kalorienziel.
- Barcode-Scan auch in Browsern ohne `BarcodeDetector` (ZXing als WebAssembly), mit Prüfziffer und UPC-E.

### Geändert

- Überarbeitete Oberfläche in allen Bereichen, Fortschrittsseite neu aufgebaut.
- Im Tagebuch lassen sich Einträge verschieben, kopieren und löschen, jeweils mit Rückgängig.
- Die Suche fasst gleiche Produkte zusammen und vergleicht Treffer je 100 g oder 100 ml.
- Unter 18 Jahren und bei Untergewicht wird kein Kaloriendefizit mehr geplant.
- Das Onboarding beginnt mit leeren Feldern und erklärt fehlende Angaben; unplausible Werte werden
  abgefangen.
- Das Onboarding übernimmt die Zeitzone des Browsers; im Profil lässt sie sich ändern.
- Tagesband-Legenden und Segmente tragen Mahlzeitennummern statt Farbfeldern.
- Gegessen, übrig und die Werte der Mahlzeiten werden gemeinsam gerundet und gehen auf.
- Marken stehen in Suchtreffern im Titel, Grundlebensmittel weiter oben.
- Die Demo meldet ohne Passwortprüfung an, legt für Crawler keine Sitzungen an und entfernt abgelaufene.
- Voraussetzung ist Node.js 22.22.2, 24.15 oder 26 beziehungsweise neuer.

### Behoben

- Private Lebensmittel konnten über den Barcode für andere Nutzer sichtbar werden.
- Im Demo-Modus ließen sich die Sitzungen anderer Besucher auflisten.
- Mahlzeitenvorauswahl und Begrüßung bei ungültiger Stunde.
- Portionen und Nährwertkopien beim Verschieben, Kopieren und Bearbeiten von Einträgen; Prüfung
  wiederhergestellter Einträge.
- Deutsche Tausendertrennzeichen in der Texteingabe und in Zahlenfeldern, ungültige Kalenderdaten.
- Aktionen nach Ablauf der Sitzung führen zur Anmeldung statt zu einer Fehlermeldung.
- Abgelehnte Formulare zeigen die Fehler an den Feldern; Listenzeilen haben einen sichtbaren Tastaturfokus.
- Beim Bearbeiten eines Eintrags werden nur geänderte Felder gespeichert.
- Änderungen an eigenen Lebensmitteln aktualisieren die Rezepte, die sie enthalten.

### Entwicklung

- `pnpm screens` rendert die Oberflächenzustände hell und dunkel als Screenshots.
- `pnpm media` erzeugt die Bilder und die Animation im README: Screenshots der laufenden App auf
  3D-Modellen in Blender.
- Die End-to-End-Tests starten ihren eigenen Server und laufen in der CI, dazu Formatprüfung und
  Abhängigkeits-Audit.
- Next.js 16.5.3, React 19.3.1, better-auth 1.7.32, Zod 4.6.7, pnpm 12.30.1; `date-fns` entfernt.
- Die Demodaten umfassen zwölf Wochen. Der Seed überspringt den Lebensmittelimport, wenn der Snapshot
  bereits geladen ist.
- Dokumentation neu gegliedert, mit Architekturentscheidungen.

## [0.1.0] - 2026-10-30

Erste veröffentlichte Fassung.

### Hinzugefügt

- Konten mit E-Mail und Passwort, Onboarding.
- Tagebuch mit Mahlzeiten, Lebensmittelsuche, eigene Lebensmittel, Favoriten und Rezepte.
- Barcode-Scan in Browsern mit `BarcodeDetector`.
- Kalorien- und Makroziele mit Tagesprofilen.
- Gewicht, Wasser und Aktivität; Auswertungen von 7 Tagen bis zu einem Jahr.
- Erfolge, das Maskottchen Milo, helles und dunkles Design, Demo-Modus.
