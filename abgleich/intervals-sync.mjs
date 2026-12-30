// Verbindung zur Garmin-Uhr über intervals.icu (freiwillig, läuft nur mit dem Secret INTERVALS_API_KEY):
//   - geplante Ausdauereinheiten mit Ablauf (steps) gehen als Workout in den Kalender von intervals.icu,
//     von dort lädt intervals.icu die nächsten sieben Tage zu Garmin Connect
//   - die FTP aus config.json geht vorher zu intervals.icu, denn dort werden Prozente in Watt umgerechnet
//   - Schlaf, Ruhepuls und HRV kommen als health/YYYY-MM-DD.json zurück
// intervals-pushed.json merkt sich Einheit -> Termin, damit nichts doppelt entsteht.
// intervals-status.json sagt der App, wann der letzte Abgleich war und ob er geklappt hat.
// DRY_RUN=1 zeigt nur, was geschehen würde.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { addDays, fail, syncWorkouts } from './intervals-push.mjs'
import { toHealth } from './intervals-workout.mjs'
import { ftpOn } from './power.mjs'

const KEY = process.env.INTERVALS_API_KEY
if (!KEY) {
  console.log('INTERVALS_API_KEY fehlt, Verbindung zu intervals.icu übersprungen.')
  process.exit(0)
}
const DRY = process.env.DRY_RUN === '1'
const BASE = process.env.INTERVALS_BASE ?? 'https://intervals.icu/api/v1/athlete/0'
const AUTH = `Basic ${Buffer.from(`API_KEY:${KEY}`).toString('base64')}`
const PUSHED = 'intervals-pushed.json'
const STATUS = 'intervals-status.json'
const BACK = 28 // Tage zurück beim ersten Lauf, danach nur die letzten paar

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback)
const write = (path, text) => DRY || writeFileSync(path, text)
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(new Date())

/** Kurze Aussetzer überbrücken. Ein neuer Termin (POST) wird nur wiederholt, wenn er sicher nicht angelegt wurde. */
async function api(method, path, body) {
  if (DRY && method !== 'GET') {
    console.log(`Probelauf: ${method} ${path} ${body?.start_date_local ?? ''}`)
    return Response.json({})
  }
  for (let i = 0; ; i++) {
    const last = i === 2
    try {
      const r = await fetch(`${BASE}${path}`, {
        method,
        headers: { authorization: AUTH, 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
      })
      if (last || !(r.status === 429 || (r.status >= 500 && method !== 'POST'))) return r
    } catch (e) {
      if (last || method === 'POST') throw new Error(`intervals.icu nicht erreichbar (${e.cause?.code ?? e.name})`)
    }
    await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)))
  }
}

// ---------- FTP angleichen (App -> intervals.icu) ----------
async function pushFtp() {
  const ftp = ftpOn(readJson('config.json', {}).ftp, today)
  if (!ftp) return undefined
  const path = '/sport-settings/Ride'
  const cur = await api('GET', path)
  if (!cur.ok) throw await fail('FTP lesen', cur)
  const { ftp: outdoor, indoor_ftp: indoor } = await cur.json()
  if (outdoor === ftp && (indoor ?? ftp) === ftp) return ftp
  const r = await api('PUT', `${path}?recalcHrZones=false`, { ftp, indoor_ftp: ftp })
  if (!r.ok) throw await fail('FTP schreiben', r)
  console.log('intervals.icu: FTP angeglichen.')
  return ftp
}

// ---------- Geplante Einheiten hochladen ----------
async function pushWorkouts() {
  // Ohne bestätigte FTP gehen Prozent-Einheiten mit Pulszone hinaus, damit nie falsche Watt ankommen
  const ftpErrors = []
  const ftp = await pushFtp().catch((e) => void ftpErrors.push(`${e.message}. Prozentwerte gehen als Pulszone hinaus.`))
  const pushed = readJson(PUSHED, {})
  const sessions = readdirSync('sessions')
    .filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
    .flatMap((f) => readJson(`sessions/${f}`, []))
  const store = () => write(PUSHED, JSON.stringify(pushed, null, 2) + '\n')
  const r = await syncWorkouts({ api, sessions, pushed, today, store, ftp })
  console.log(`intervals.icu: ${r.planned} geplante Workouts, ${r.changed} geändert.`)
  return { ...r, errors: [...ftpErrors, ...r.errors] }
}

// ---------- Schlaf, Ruhepuls und HRV holen ----------
async function pullHealth() {
  mkdirSync('health', { recursive: true })
  const first = !readdirSync('health').length
  const r = await api('GET', `/wellness?oldest=${addDays(today, first ? -BACK : -3)}&newest=${today}`)
  if (!r.ok) throw await fail('Tageswerte', r)
  let n = 0
  for (const w of await r.json()) {
    const next = toHealth(w)
    if (!next || !/^\d{4}-\d{2}-\d{2}$/.test(w.id)) continue
    const path = `health/${w.id}.json`
    const prev = readJson(path, {})
    const text = JSON.stringify({ ...prev, ...next }) + '\n'
    if (existsSync(path) && readFileSync(path, 'utf8') === text) continue
    write(path, text)
    n++
  }
  console.log(`intervals.icu: ${n} Tage mit neuen Werten.`)
}

// Ein Fehler beim einen soll das andere nicht verhindern
const [workouts, health] = await Promise.allSettled([pushWorkouts(), pullHealth()])
const errors = [
  ...(workouts.status === 'rejected' ? [String(workouts.reason?.message ?? workouts.reason)] : workouts.value.errors),
  ...(health.status === 'rejected' ? [String(health.reason?.message ?? health.reason)] : []),
]
for (const e of errors) console.error(e)

const at = new Date().toISOString()
const ok = !errors.length
const status = { at, ok, okAt: ok ? at : readJson(STATUS, {}).okAt }
if (workouts.value) Object.assign(status, { planned: workouts.value.planned, changed: workouts.value.changed })
if (!ok) status.errors = errors.slice(0, 5)
write(STATUS, JSON.stringify(status, null, 2) + '\n')
if (!ok) process.exitCode = 1
