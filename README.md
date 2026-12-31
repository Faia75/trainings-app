# Trainings-App

Persönliche Web-App zum Planen, Aufzeichnen und Auswerten von Klettern, Ausdauer und Physio. Optimiert für iPhone (hoch) und iPad (quer), läuft auch ohne Netz.

Vite, React, TypeScript, Hash-Router. Kein eigener Server: Die App liegt auf GitHub Pages, die Trainingsdaten liegen als JSON in einem privaten Repo.

## Entwickeln

```sh
npm ci
npm run dev      # lokal starten
npm test         # Rechenregeln (Vitest)
npm run build    # Typprüfung + Build nach dist/
npm run e2e      # Bedienung im Browser (Playwright, braucht vorher den Build)
```

Ohne Zugangsdaten arbeitet die App nur mit dem Speicher im Gerät. Für den Trainer ohne Tindeq gibt es ein Demo-Gerät: `localStorage.setItem('ta-demo-force', '1')`.

Jeder Pull Request führt Tests und Build aus (`.github/workflows/test.yml`). Ein Push auf `main` veröffentlicht die App. Weil ein Service Worker sie zwischenspeichert, erscheint ein Update erst nach einem Neustart der App.

**Dieses Repo ist öffentlich.** Keine echten Trainingsdaten, Tokens oder Gesundheitsangaben einchecken, auch nicht in Tests. Die Tests arbeiten mit erfundenen Daten. Das gilt auch für Texte und Bilder in Pull Requests.

## Aufbau

| Ort | Inhalt |
| --- | --- |
| `src/App.tsx` | Navigation: Übersicht (Startseite am Laptop, am iPad quer ein Reiter), Heute, Kalender, Aufzeichnen, Planung, Auswertung |
| `src/views/` | Eine Datei pro Ansicht bzw. Trainer |
| `src/components/` | Diagramme, Eingaben, Übungsskizzen |
| `src/lib/store.tsx` | Laden, Speichern, Abgleich |
| `src/lib/` | Rechenregeln ohne Oberfläche, getestet in `tests/` |
| `abgleich/` | Skripte für Strava, Google-Kalender und Garmin. Der Workflow im Daten-Repo lädt sie in einer festen Version. Nach einer Änderung hier dort `ref` anpassen |

## Daten

| Datei im Daten-Repo | Inhalt |
| --- | --- |
| `sessions/YYYY-MM.json` | Geplante und erledigte Einheiten |
| `strava/YYYY-MM.json` | Importierte Aktivitäten, mit Kennzahlen aus den Sekundenwerten (`abgleich/activity-stats.mjs`) |
| `curves/<id>.json` | Kraftkurven einer Einheit, erst beim Öffnen geladen |
| `checkins/YYYY.json` | Tages-Check (Schlaf, Müdigkeit, Schmerz) |
| `config.json` | Einstellungen, FTP mit Verlauf, Routinen, Blöcke, Ziele, Projekte |
| `intervals-status.json` | Letzter Abgleich mit intervals.icu, gezeigt unter Einstellungen → Garmin (`watch.ts`) |
| `sync-status.json` | Letzter Lauf je Dienst, gezeigt unter Einstellungen → Datenspeicher & Sync; „Jetzt synchronisieren“ startet den Abgleich (`external.ts`) |

Die Typen stehen in `src/lib/types.ts`.

### Speichern und Abgleich

1. Jede Änderung kommt zuerst in eine Warteschlange auf dem Gerät (IndexedDB) und gilt dort sofort als gespeichert.
2. Danach lädt die App sie im Hintergrund hoch. Ohne Netz oder mit abgelaufenem Token bleibt sie in der Warteschlange.
3. Hat ein anderes Gerät die Datei inzwischen geändert, wird sie neu gelesen und die eigene Änderung darauf angewendet. Einheiten, Tages-Check und Einstellungen werden Feld für Feld zusammengeführt (`merge.ts`). Haben beide Geräte dasselbe Feld geändert, fragt die App.
4. Kommt die App nach mehr als fünf Minuten in den Vordergrund, holt sie neue Daten, ausser ein Training läuft.
5. Weitere Änderungen sammelt die App 30 Sekunden lang. Beim Verlassen der App gehen sie sofort hoch.

### Sicherheit

- Das GitHub-Token liegt nur auf dem Gerät. Es braucht „Contents: Read and write“ für das Daten-Repo und sonst nichts, vor allem nicht „Workflows“.
- Der Build setzt eine Inhaltsrichtlinie (CSP, `vite.config.ts`): Die App verbindet sich nur mit `api.github.com`. Braucht sie eine weitere Adresse, dort ergänzen.
- Vollsicherung und Zurückspielen: `fullBackup.ts`. Gerät leeren: `wipeDevice` in `idb.ts`.

## Trainingsregeln

| Regel | Ort |
| --- | --- |
| Vorschläge auf „Heute“ aus Schmerz, Schlaf und Müdigkeit | `readiness.ts` |
| Tagesurteil (normal, locker, Pause) und Ampel je Sportart | `verdict.ts` |
| Schmerzort, Hinweis nach über einer Woche | `pain.ts` |
| Schmerz und Meter bergab | `descent.ts` |
| Steigerung und Reserve bei Kraftübungen | `exerciseLog.ts` |
| Aufwärmsätze | `workout.ts` |
| Wochenrückblick | `weekReview.ts` |
| Warnungen bei zu wenig Pause zwischen harten Einheiten | `recovery.ts` |
| Kraft: Reihenfolge im Wechsel, Pausen, letztes Mal, Schmerz je Übung | `sets.ts` |
| Hinweise, Takt, Last und Kurzfassung aus dem Plan lesen | `planText.ts` |
| Tempo beim Klettern aus den Uhrzeiten der Versuche | `pace.ts` |
| Töne und Stimme der Timer | `sound.ts` |
| Steigerung der Fingerlasten im nächsten Block | `progression.ts` |
| Belastung (Minuten × Anstrengung × Dichte), 7 gegen 28 Tage | `stats.ts` |
| Fünf Pulszonen: Grenzen je Sportart, Zeit pro Zone | `zones.ts` |
| Trainingsstand (Fitness 42 Tage, Ermüdung 7 Tage) und Last pro Woche mit Plan | `form.ts` |
| Pace/Watt bei gleichem Puls und Bestwerte | `perf.ts` |
| Fortschritt der Ziele und Projekte | `goals.ts` |
| Muskelbild am Ende eines erledigten Trainings (`sessionMuscles`) | `bodyLoad.ts` |
| Belastung und Restermüdung pro Muskel mit persönlicher Grenze nach Trainingsstand und Tages-Check, Zeit unter Last der Finger (Übersicht am Laptop) | `bodyLoad.ts` |

Die Vorschläge sind einfache, feste Regeln und kein Ersatz für eine medizinische Abklärung.
