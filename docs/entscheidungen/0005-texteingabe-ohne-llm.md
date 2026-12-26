# ADR 0005: Texteingabe mit festem Parser statt Sprachmodell

Status: angenommen

## Kontext

Eine Mahlzeit soll sich als Satz eingeben lassen ("2 Eier, 150 g Skyr und eine Banane"). Das Projekt soll
ohne API-Schlüssel laufen, und eine falsche Zuordnung verfälscht das Tagebuch.

## Entscheidung

Ein deterministischer Parser zerlegt den Text in Menge, Einheit und Name. Die Zuordnung nutzt die eigene
Historie, kuratierte Grundlebensmittel und die vorhandene Suche. Unter einer Mindestbewertung bleibt eine
Position offen. Vor dem Speichern sieht der Nutzer alle Zuordnungen, getroffene Annahmen und Alternativen
und kann sie ändern. Gespeichert wird in einer Transaktion, rückgängig machbar.

## Alternativen

- **Sprachmodell über eine API.** Versteht freiere Sätze, kostet aber Geld je Anfrage, braucht einen
  Schlüssel, sendet Eingaben an Dritte und liefert nicht wiederholbare Ergebnisse.
- **Nur Suche.** Bleibt möglich, ist bei mehreren Positionen aber langsamer.

## Folgen

- Gleiche Eingabe ergibt gleiches Ergebnis, das Verhalten ist testbar. `evaluation.test.ts` verlangt
  mindestens 90 % richtige Lebensmittel, höchstens zwei falsche und 95 % richtige Mengen über einen festen
  Fallkatalog. Der Katalog wurde beim Entwickeln verwendet, die Werte sind daher eine Obergrenze für freie
  Eingaben.
- Stichprobe mit unbekannten Eingaben (Dezember 2026, einmalig): 30 Sätze mit 35 Positionen, die nicht zum
  Abstimmen dienten, gegen den vollen Bestand. Im ersten Lauf stimmte bei 32 Positionen das Lebensmittel,
  bei 30 auch die Portion. Die meisten dieser Fehler sind seitdem behoben, deshalb taugen die Sätze nicht
  mehr als unabhängiger Test. Sie liegen nicht im Repository.
- Ungewöhnliche Formulierungen werden nicht verstanden und bleiben sichtbar offen.
- Grenzen: 1.000 Zeichen und 25 Positionen je Eingabe.

Code: `src/domain/quick-entry`, `src/server/services/quick-entry`.
