# Makros und Tagesprofile

Code: `src/domain/macros` (reine Funktionen), `src/server/services/goals` (Zielprofile).

## 1. Grundlagen

Protein und Kohlenhydrate zählen mit 4 kcal je Gramm, Fett mit 9. Gespeichert werden immer ganze Gramm;
Prozente sind nur eine Eingabe- und Anzeigeform.

## 2. Drei Eingabearten

| Art       | Eingabe              | Ergebnis                                             |
| --------- | -------------------- | ---------------------------------------------------- |
| `percent` | Anteile in Prozent   | Gramm aus den Anteilen; Summe muss 100 ± 0,5 ergeben |
| `grams`   | Protein und Fett     | Kohlenhydrate füllen die restlichen Kalorien         |
| `auto`    | nichts (Profildaten) | Empfehlung nach Abschnitt 4                          |

Reichen die Kalorien für Protein und Fett nicht, wird das Ziel nicht gespeichert.

Vorlagen für die Prozenteingabe (`presets.ts`), Protein / Kohlenhydrate / Fett:

| Ausgewogen   | Proteinreich | Low Carb     | Ausdauer     | Keto        |
| ------------ | ------------ | ------------ | ------------ | ----------- |
| 30 / 40 / 30 | 40 / 30 / 30 | 35 / 20 / 45 | 20 / 55 / 25 | 25 / 5 / 70 |

## 3. Rundung

Die Energie der ganzen Gramm darf höchstens 5 kcal vom Kalorienziel abweichen
(`MACRO_KCAL_TOLERANCE`). Dafür gleichen die Kohlenhydrate aus:

1. Protein und Fett werden auf ganze Gramm gerundet.
2. Kohlenhydrate = (Kalorien − 4·Protein − 9·Fett) / 4, gerundet.
3. Sind 0 g Kohlenhydrate gewollt oder würde der Rest negativ, gleicht Fett aus.
4. Übersteigt schon das Protein das Ziel, gleicht das Protein aus.

Im Modus `grams` werden die eingegebenen Werte für Protein und Fett nie verändert.

## 4. Empfehlung (`auto`)

**Bezugsgewicht.** Bei höherem Körpergewicht zählt nur ein Teil davon: Anker ist das Gewicht bei BMI 25
(ohne Größe: das Zielgewicht), darüber zählen 25 %.

**Protein** je Kilogramm Bezugsgewicht: Abnehmen 2,0, Halten 1,6, Zunehmen 1,8. Die Aktivität verschiebt den
Wert um −0,2 bis +0,2. Er bleibt zwischen 1,2 und 2,2 g und unter 40 % der Kalorien.

**Fett:** Anteil an den Kalorien (Abnehmen 25 %, Halten 30 %, Zunehmen 25 %), mindestens 0,6 g je Kilogramm,
höchstens 40 % der Kalorien.

**Kohlenhydrate:** der Rest.

Die Oberfläche zeigt für jede Entscheidung eine Begründung. Die Richtwerte orientieren sich an Morton et al.
(Br J Sports Med 2018) und den Empfehlungen von ISSN, ACSM, DGE, EFSA und IOM.

**Hinweise** (blockieren nicht): unter 1200 kcal, unter 50 g Kohlenhydrate, Fett unter 20 % der Kalorien oder
unter 0,5 g je Kilogramm, Protein über 2,5 g je Kilogramm.

**Beispiel** mit 2300 kcal, 84 kg, 180 cm, Ziel Abnehmen, moderat aktiv: Bezugsgewicht 81,75 kg, 164 g
Protein, 64 g Fett, 267 g Kohlenhydrate (zusammen 2300 kcal).

## 5. Tagesprofile

Ein Tagesprofil weicht an bestimmten Wochentagen vom Standardziel ab. `deriveDayProfile` leitet es aus dem
Standardprofil ab: Protein bleibt gleich, die Kalorienänderung geht vor allem in die Kohlenhydrate, Fett
sinkt durch eine Umverteilung nie unter die Hälfte des Ausgangswerts.

| Art          | Kalorien | Umverteilung Fett zu Kohlenhydraten |
| ------------ | -------: | ----------------------------------: |
| Trainingstag |     +250 |                                   0 |
| Ruhetag      |     −250 |                                   0 |
| High Carb    |     +200 |                           +150 kcal |
| Low Carb     |     −200 |                           −150 kcal |
| Refeed       |     +500 |                           +200 kcal |

Profile, die die Kalorien senken, werden nicht angeboten, wenn nach der
[Kalorienlogik](calorie-engine.md#4-zielberechnung-und-sicherheitsregeln) kein Defizit erlaubt ist. Abgeleitete
Profile speichern feste Gramm und ändern sich nicht mit, wenn das Standardziel später angepasst wird.

## 6. Welches Ziel gilt an einem Tag

```mermaid
flowchart TD
  A{"Ist dem Datum ausdrücklich ein Profil zugewiesen?"} -- ja --> P["dieses Profil"]
  A -- nein --> B{"Gibt es ein Profil für den Wochentag?"}
  B -- ja --> W["Wochentagsprofil"]
  B -- nein --> S["Standardprofil"]
```

Jeder Wochentag gehört höchstens zu einem aktiven Profil. Profile werden archiviert statt gelöscht. Die
Zuweisung zu einem einzelnen Datum gibt es als Servicefunktion (`setDayProfile`), aber noch nicht in der
Oberfläche. Wie die Ziele eines Tages festgehalten werden, steht in der
[Nährwertberechnung](nutrition-engine.md#4-tagesziele-und-ihr-stand).

## 7. Service-API (`@/server/services/goals`)

| Funktion                                                       | Zweck                                         |
| -------------------------------------------------------------- | --------------------------------------------- |
| `upsertDefaultGoalProfile`                                     | Standardprofil anlegen oder ändern            |
| `createDerivedGoalProfile`                                     | Tagesprofil aus dem Standard ableiten         |
| `createGoalProfile`, `updateGoalProfile`, `setProfileWeekdays` | Profile frei anlegen und ändern               |
| `archiveGoalProfile`                                           | Profil archivieren (das Standardprofil nicht) |
| `listGoalProfiles`, `getDefaultGoalProfile`                    | Lesen                                         |
| `resolveGoalProfileForDate`, `resolveGoalProfilesForRange`     | Auflösung nach Abschnitt 6                    |

Nach jeder Änderung an Profilen ruft der Aufrufer in derselben Transaktion `refreshTargetsFrom` auf, damit
heutige und künftige Tage die neuen Ziele bekommen.
