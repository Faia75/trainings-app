# Abgleich

Skripte für das private Daten-Repo: Strava holen und hochladen, Google-Kalender, Garmin über intervals.icu.
Der Workflow `Abgleich` im Daten-Repo lädt sie von hier in einer festen Version (Commit-Nummer) und führt sie dort aus.

Warum hier: Das Token der App darf nur das Daten-Repo ändern. Lägen die Skripte dort, könnte ein gestohlenes Token sie
umschreiben und so an die Zugänge zu Strava, Google und intervals.icu kommen. Die Zugänge selbst stehen nur als Secrets im Daten-Repo.

Nach einer Änderung: hier mergen, dann im Daten-Repo in `.github/workflows/abgleich.yml` die Commit-Nummer bei `ref` anpassen.
Tests: `npm run test:abgleich`.
