# Aktivität, Schritte und Wasser

Code: `src/domain/activity`, `src/server/services/{activity,water}`, `src/server/integrations`.

## 1. Daten

| Tabelle         | Inhalt                                                                                  |
| --------------- | --------------------------------------------------------------------------------------- |
| `activities`    | ein Training oder die Schrittsumme eines Tages je Quelle                                |
| `water_entries` | ein Eintrag je Getränk in ml                                                            |
| `user_profiles` | `add_activity_calories`, `step_goal` (Standard 8.000), `water_goal_ml` (Standard 2.500) |

Manuelle Schritte sind genau eine Zeile je Tag; 0 Schritte löschen sie. Importe sind über
`(user_id, source, external_id)` idempotent.

## 2. Kalorienlogik

- **Netto statt brutto:** `(MET − 1) × kg × Stunden`. Der Ruheumsatz (1 MET) steckt bereits im Tagesziel und
  würde sonst doppelt zählen. MET-Werte aus dem Compendium of Physical Activities, je Eintrag mit Code in
  `src/domain/activity/met.ts`.
- **Gewicht für die Schätzung:** letzte Wägung, sonst Startgewicht, sonst 70 kg mit Hinweis.
- **Eigene Angabe:** Eine selbst eingegebene Kalorienzahl ersetzt die Schätzung und bleibt bei Änderungen der
  Dauer erhalten.
- **Schritte zählen nicht zum Budget,** weil Alltagsbewegung schon im Aktivitätsfaktor enthalten ist. Die
  daraus geschätzten Kalorien (100 Schritte je Minute bei 3,5 MET) werden nur angezeigt.
- **Mehrere Schrittquellen** werden nicht addiert: je Quelle summiert, dann gilt der höchste Wert.
- Ob Aktivitätskalorien das Tagesbudget erhöhen, ist eine Einstellung.

## 3. Integrationen

Echte Anbindungen an Geräte oder Dienste gibt es nicht. Vorbereitet ist eine Schnittstelle:

- `ActivityProvider` (`types.ts`) holt und normalisiert Daten.
- `importActivities` ist der einzige Schreibweg: Zod-Prüfung, Deduplizierung und Kalorienregeln gelten für
  jede Quelle gleich.
- `registry.ts` kennt `manual` sowie Platzhalter für Apple Health, Health Connect, Garmin und Fitbit, die
  sich als nicht verfügbar melden und keine Daten erzeugen.

Was für echte Anbindungen fehlt:

| Quelle                       | Voraussetzung                                                       |
| ---------------------------- | ------------------------------------------------------------------- |
| Apple Health, Health Connect | native App, die auf dem Gerät liest und an die App sendet           |
| Garmin, Fitbit               | freigegebene Entwicklerkonten, OAuth, Token-Speicher (neue Tabelle) |

## 4. Grenzen

Ein bestehendes Training lässt sich in der Oberfläche nicht bearbeiten, nur löschen und neu anlegen.
