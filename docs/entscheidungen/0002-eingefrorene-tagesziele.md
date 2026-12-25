# ADR 0002: Tagesziele vergangener Tage sind eingefroren

Status: angenommen

## Kontext

Ziele ändern sich (neues Gewicht, anderes Tempo, neues Tagesprofil). Rückblicke wie "Ziel erreicht"
sollen sich auf das Ziel beziehen, das an dem Tag galt.

## Entscheidung

`daily_nutrition` hält je Nutzer und Tag Kalorien- und Makroziel fest. Für vergangene Tage (nach der
Zeitzone des Nutzers) mit einer Zeile sind diese Werte fest. Nur eine ausdrückliche Wahl eines
Tagesprofils für genau diesen Tag ändert sie. Heute und künftige Tage folgen den aktuellen Profilen:
gewähltes Profil, sonst Wochenplan, sonst Standardprofil. Bei Zieländerungen aktualisiert
`refreshTargetsFrom` nur ab heute.

## Alternativen

- **Ziel immer aktuell berechnen.** Kein Zusatzspeicher, aber die Vergangenheit würde sich still ändern.
- **Zielprofile mit Gültigkeitszeitraum.** Vollständig nachvollziehbar, aber deutlich komplexer bei
  Wochenplänen und Ausnahmen einzelner Tage.

## Folgen

- Die Zeile entsteht beim ersten Eintrag eines Tages. Wird für einen vergangenen Tag ohne Zeile
  nachträglich geloggt, gilt das zu diesem Zeitpunkt aktuelle Ziel und wird dann festgehalten.
- Vergangene Tage ohne Zeile werden mit den aktuellen Profilen gelesen.
- Ob verbrannte Aktivitätskalorien angerechnet werden, ist nicht eingefroren: Es gilt die aktuelle
  Einstellung, auch für alte Tage.

Code: `src/server/services/nutrition/targets.ts`, Test: `src/server/services/nutrition/nutrition.test.ts`.
