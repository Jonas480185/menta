# Kalorienlogik

Code: `src/domain/calories` (reine Funktionen), `src/server/services/calories` (Profil laden, Ergebnis
speichern). Alle Ergebnisse sind Schätzungen und werden in der Oberfläche als solche bezeichnet. Die App
ersetzt keine medizinische Beratung.

## 1. Ablauf

```mermaid
flowchart LR
  A["Körperdaten und Aktivität"] --> B["Grundumsatz (Formel)"]
  B --> C["Erhaltungsbedarf = Grundumsatz × Faktor"]
  C --> D["Anpassung nach Ziel und Tempo"]
  D --> E["Deckel, Untergrenze, Ausschlüsse"]
  E --> F["Tagesziel, auf 10 kcal gerundet"]
```

## 2. Parameter

Die Zahlen stehen in `src/domain/calories/constants.ts`.

| Aktivität     | Faktor |
| ------------- | -----: |
| Kaum aktiv    |    1,2 |
| Leicht aktiv  |  1,375 |
| Moderat aktiv |   1,55 |
| Sehr aktiv    |  1,725 |
| Extrem aktiv  |    1,9 |

| Ziel     | Entspannt | Moderat | Ambitioniert |
| -------- | --------: | ------: | -----------: |
| Abnehmen | −250 kcal |    −500 |         −750 |
| Zunehmen |      +150 |    +300 |   (entfällt) |

Für Gewichtsänderungen wird mit 7700 kcal je Kilogramm gerechnet (Faustregel nach Wishnofsky, 1958).

## 3. Formeln

| Formel                            | Grundumsatz in kcal                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Mifflin-St Jeor (1990, Standard)  | `10·kg + 6,25·cm − 5·Alter + s`, mit s = +5 (männlich), −161 (weiblich), −78 (ohne Angabe)                                   |
| Harris-Benedict, revidiert (1984) | männlich `88,362 + 13,397·kg + 4,799·cm − 5,677·Alter`, weiblich `447,593 + 9,247·kg + 3,098·cm − 4,330·Alter`, sonst Mittel |
| Katch-McArdle                     | `370 + 21,6 × fettfreie Masse`, braucht den Körperfettanteil (2 bis 70 %)                                                    |

Fehlt für Katch-McArdle ein gültiger Körperfettanteil, rechnet der Service mit Mifflin-St Jeor und sagt das
in einem Hinweis.

Quellen: Mifflin et al., Am J Clin Nutr 1990;51:241-247. Roza und Shizgal, Am J Clin Nutr 1984;40:168-182.
Katch und McArdle.

## 4. Zielberechnung und Sicherheitsregeln

`computeCalorieTarget` gilt für jede Formel:

1. Erhaltungsbedarf = Grundumsatz × Aktivitätsfaktor.
2. Anpassung nach Ziel und Tempo. Beim Zunehmen gibt es höchstens „Moderat“.
3. Ein Defizit beträgt höchstens 25 % des Erhaltungsbedarfs.
4. Untergrenze bei Defizit: der höhere Wert aus Grundumsatz und 1200 kcal (weiblich), 1500 kcal (männlich)
   oder 1350 kcal (ohne Angabe), aber nie über dem Erhaltungsbedarf.
5. Kein Defizit (`eligibility.ts`) unter 18 Jahren, bei einem BMI unter 18,5 oder wenn das Zielgewicht einen
   BMI unter 18,5 ergäbe. Die App rechnet dann mit „Gewicht halten“ und erklärt, warum.

Jede Regel, die greift, erzeugt einen Hinweis in verständlicher Sprache.

**Selbst festgelegtes Ziel.** Die Formulare nehmen 800 bis 10.000 kcal an. Ein Wert unter der Untergrenze wird
beim Onboarding mit einem Hinweis versehen, aber nicht überschrieben. Wer nach Regel 5 kein Defizit bekommt,
kann auch von Hand kein Ziel unter dem Erhaltungsbedarf speichern (`assertTargetAllowed`, serverseitig).

**Grenzen der Eingabe.** Die Formulare akzeptieren 14 bis 120 Jahre, 100 bis 250 cm und 30 bis 300 kg
(`INPUT_LIMITS`). Die Rechenfunktionen sind toleranter (`BODY_LIMITS`, passend zu den Datenbank-Constraints).

## 5. Beispiel

Referenzprofil der Tests: männlich, 30 Jahre, 180 cm, 82 kg, moderat aktiv, Ziel Abnehmen mit Tempo „Moderat“.

| Schritt          |                             Ergebnis |
| ---------------- | -----------------------------------: |
| Grundumsatz      | 820 + 1125 − 150 + 5 = **1800 kcal** |
| Erhaltungsbedarf |          1800 × 1,55 = **2790 kcal** |
| Anpassung        |                        **−500 kcal** |
| Tagesziel        |                        **2290 kcal** |

Deckel (697 kcal) und Untergrenze (1800 kcal) greifen hier nicht.

## 6. Eine Formel hinzufügen

Mit `defineCalculator({ id, name, description, bmr, requires?, canCalculate? })` in `calculators.ts`
definieren und in `CALCULATORS` eintragen. Zielberechnung, Deckel und Untergrenze gelten automatisch.

## 7. Verbrauch aus Messdaten

Wer genug Tagebuch- und Gewichtsdaten hat, bekommt zusätzlich eine Schätzung des tatsächlichen Verbrauchs,
die dieselben Regeln aus Abschnitt 4 verwendet: [Energiebilanz](energy-balance.md).
