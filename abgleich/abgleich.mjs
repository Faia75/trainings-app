// Führt einen Dienst aus und hält das Ergebnis in sync-status.json fest (die App zeigt es in den Einstellungen).
// Aufruf im Daten-Repo: node <pfad>/abgleich.mjs <dienst>, zum Schluss: node <pfad>/abgleich.mjs pruefen
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FILE = 'sync-status.json'
const SCRIPTS = { strava: 'strava-sync.mjs', upload: 'strava-push.mjs', kalender: 'gcal-sync.mjs', garmin: 'intervals-sync.mjs' }

const name = process.argv[2]
const status = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}

if (name === 'pruefen') {
  const bad = Object.entries(status).filter(([, s]) => !s.ok)
  for (const [k, s] of bad) console.error(`${k}: ${s.error}`)
  process.exit(bad.length ? 1 : 0)
}
if (!SCRIPTS[name]) throw new Error(`Unbekannter Dienst: ${name}`)

const r = spawnSync(process.execPath, [fileURLToPath(new URL(SCRIPTS[name], import.meta.url))], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
process.stdout.write(r.stdout ?? '')
process.stderr.write(r.stderr ?? '')
// Nicht eingerichtet oder Probelauf: nichts festhalten
if (process.env.DRY_RUN === '1' || process.env.CHECK_SCOPE === '1') process.exit(0)
if (/übersprungen\.\s*$/.test(r.stdout ?? '') && r.status === 0) {
  if (!status[name]) process.exit(0)
  delete status[name]
} else {
  const at = new Date().toISOString()
  const ok = r.status === 0
  const lines = (r.stderr ?? '').split('\n').map((l) => l.trim())
  const error = lines.find((l) => /^\w*Error: /.test(l))?.replace(/^\w*Error: /, '') ?? lines.find(Boolean) ?? 'abgebrochen'
  status[name] = { at, ok, okAt: ok ? at : status[name]?.okAt, ...(ok ? {} : { error: error.slice(0, 200) }) }
}
writeFileSync(FILE, JSON.stringify(status, null, 2) + '\n')
