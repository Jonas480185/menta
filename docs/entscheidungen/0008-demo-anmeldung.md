# ADR 0008: Demo-Anmeldung ohne Passwortprüfung

Status: angenommen

## Kontext

Im Demo-Modus (`DEMO_MODE=true`) soll jeder Besucher ohne Formular im gemeinsamen Demo-Konto landen. Eine
erste Fassung meldete mit dem öffentlichen Demo-Passwort an. Das Passwort-Hashing (scrypt) kostete je
Besuch rund 100 ms CPU und schützte nichts. Crawler und Clients ohne Cookies erzeugten dazu
Weiterleitungsschleifen und viele Sitzungen.

## Entscheidung

Ein nur serverseitig erreichbarer better-auth-Endpunkt legt die Sitzung ohne Passwortprüfung an.
Automatisch angemeldet wird nur eine echte Browser-Navigation. Andere Clients bekommen eine statische Seite
mit Schaltfläche. Eine Schleifensperre fängt Clients ohne Cookies ab, `robots.txt` sperrt alles. Ändern von
Passwort, E-Mail und Konto, Registrierung, Kontolöschung und Sitzungsverwaltung sind im Demo-Modus
gesperrt.

## Alternativen

- **Anmeldung mit Passwort beibehalten.** Unnötige Rechenzeit.
- **Demo ohne Sitzung.** Alle Services bräuchten einen Sonderweg.

## Folgen

- Je neuem Besucher entfällt das Hashing von rund 100 ms CPU.
- `/api/auth/sign-in/email` bleibt erreichbar und unterliegt dem Rate-Limit von better-auth.
- Alle Besucher teilen sich die Daten. Abgelaufene Sitzungen werden täglich entfernt und die Demo-Einträge
  auf das aktuelle Datum verschoben.

Code: `src/app/api/demo`, `src/server/auth/demo.ts`, `src/server/services/demo`.
