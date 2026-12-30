// Holt Aktivitäten von Strava und schreibt sie als Einheiten nach strava/YYYY-MM.json.
// Läuft als GitHub Action im Daten-Repo (siehe README.md hier).
// Benötigte Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { statsVersion, activityStats } from './activity-stats.mjs'

const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = process.env
// DAYS gesetzt (manueller Lauf): so viele Tage zurück laden.
// Sonst inkrementell: nur ab der neuesten gespeicherten Aktivität (minus 3 Tage Puffer
// für nachträglich hochgeladene oder bearbeitete Aktivitäten).
const DAYS = process.env.DAYS ? Number(process.env.DAYS) : undefined

if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN) {
  console.log('Strava-Secrets fehlen, Sync übersprungen.')
  process.exit(0)
}

const tokenRes = await fetch('https://www.strava.com/oauth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    client_id: STRAVA_CLIENT_ID,
    client_secret: STRAVA_CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: STRAVA_REFRESH_TOKEN,
  }),
})
if (!tokenRes.ok) throw new Error(`Strava-Token: ${tokenRes.status} ${await tokenRes.text()}`)
const { access_token } = await tokenRes.json()

function latestStored() {
  if (!existsSync('strava')) return undefined
  const files = readdirSync('strava').filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort()
  for (const f of files.reverse()) {
    const list = JSON.parse(readFileSync(`strava/${f}`, 'utf8'))
    if (list.length) return list.map((s) => s.date).sort().at(-1)
  }
  return undefined
}
const latest = DAYS ? undefined : latestStored()
const after = latest
  ? Math.floor(Date.parse(latest) / 1000) - 3 * 86400
  : Math.floor(Date.now() / 1000) - (DAYS ?? 30) * 86400
console.log(latest ? `Inkrementell ab ${new Date(after * 1000).toISOString().slice(0, 10)}` : `Lade die letzten ${DAYS ?? 30} Tage`)
const activities = []
for (let page = 1; ; page++) {
  const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`, {
    headers: { Authorization: `Bearer ${access_token}` },
  })
  if (!r.ok) throw new Error(`Strava-Aktivitäten: ${r.status} ${await r.text()}`)
  const batch = await r.json()
  activities.push(...batch)
  if (batch.length < 100) break
}
console.log(`${activities.length} Aktivitäten geladen.`)

// Von der App hochgeladene Aktivitäten (scripts/strava-push.mjs) nicht als Doppel zurückholen
const ownUploads = new Set(
  Object.values(existsSync('strava-pushed.json') ? JSON.parse(readFileSync('strava-pushed.json', 'utf8')) : {})
    .map((p) => p.activityId)
    .filter(Boolean),
)
const isOwnUpload = (a) => ownUploads.has(a.id) || /^ta-/.test(a.external_id ?? '') || /Aus der Trainings-App\s*$/.test(a.description ?? '')

function mapType(sport, name = '') {
  const s = (sport || '').toLowerCase()
  if (s.includes('ride') || s.includes('cycl')) return ['endurance', 'ride']
  if (s.includes('run')) return ['endurance', 'run']
  if (s.includes('nordicski')) return ['endurance', 'xcski']
  if (s.includes('alpineski') || s.includes('snowboard')) return ['endurance', 'piste']
  if (s.includes('backcountry')) return ['endurance', 'skitour']
  if (s.includes('hike') || s.includes('walk') || s.includes('snowshoe')) return ['endurance', 'hike']
  if (s.includes('climb')) return ['climbing', /boulder/i.test(name) ? 'boulder' : 'rope']
  if (s.includes('weight') || s.includes('crossfit')) return ['climbing', 'strength']
  if (s.includes('yoga') || s.includes('pilates')) return ['health', 'mobility']
  return ['endurance', 'other']
}

// Bei Bergtagen und Klettern zählt die Gesamtzeit, sonst die Bewegungszeit
const USE_ELAPSED = new Set(['boulder', 'rope', 'hike', 'skitour', 'piste', 'strength', 'mobility'])

const byMonth = new Map()
for (const a of activities) {
  if (isOwnUpload(a)) continue
  const [section, type] = mapType(a.sport_type || a.type, a.name)
  const local = a.start_date_local // "2026-12-11T07:30:00Z" (lokale Zeit)
  const s = {
    id: `strava-${a.id}`,
    date: local.slice(0, 10),
    time: local.slice(11, 16),
    section,
    type,
    status: 'done',
    title: a.name,
    durationMin: Math.round((USE_ELAPSED.has(type) ? a.elapsed_time : a.moving_time) / 60),
    notes: a.description || undefined,
    source: 'strava',
    endurance: {
      sportType: a.sport_type || a.type,
      distanceKm: a.distance ? Math.round(a.distance / 10) / 100 : undefined,
      elevationM: a.total_elevation_gain || undefined,
      movingTimeMin: Math.round(a.moving_time / 60),
      avgHr: a.average_heartrate || undefined,
      maxHr: a.max_heartrate || undefined,
      avgWatts: a.average_watts || undefined,
      deviceWatts: a.device_watts || undefined, // true = echter Leistungsmesser, sonst schätzt Strava
      relativeEffort: a.suffer_score || undefined,
      stravaId: a.id,
      workoutType: a.workout_type ?? undefined,
    },
  }
  const m = s.date.slice(0, 7)
  if (!byMonth.has(m)) byMonth.set(m, [])
  byMonth.get(m).push(s)
}

// Runden (Laps) für Aktivitäten nachladen, die noch keine haben
async function fetchLaps(id) {
  const r = await fetch(`https://www.strava.com/api/v3/activities/${id}/laps`, { headers: { Authorization: `Bearer ${access_token}` } })
  if (!r.ok) return undefined
  const laps = await r.json()
  if (laps.length < 2 || laps.some((l) => !l.moving_time)) return undefined
  return laps.map((l) => ({
    sec: l.moving_time,
    distM: Math.round(l.distance),
    ...(l.average_heartrate ? { avgHr: Math.round(l.average_heartrate * 10) / 10 } : {}),
    ...(l.average_watts ? { avgW: Math.round(l.average_watts) } : {}),
  }))
}

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

await mkdir('strava', { recursive: true })
for (const [m, list] of byMonth) {
  const path = `strava/${m}.json`
  const old = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : []
  const map = new Map(old.filter((s) => !ownUploads.has(s.endurance?.stravaId)).map((s) => [s.id, s]))
  for (const s of list) {
    const prev = map.get(s.id)
    // Runden nur beim ersten Mal laden, bekannte Aktivitäten nicht erneut abfragen
    if (prev) s.endurance.laps = prev.endurance?.laps
    else if (s.endurance.distanceKm) s.endurance.laps = await fetchLaps(s.endurance.stravaId)
    // Vorhandene Einträge aktualisieren statt ersetzen: zusätzliche Felder (z.B. Kalorien) bleiben erhalten
    map.set(s.id, prev ? { ...prev, ...clean(s), endurance: { ...prev.endurance, ...clean(s.endurance) } } : s)
  }
  const next = [...map.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const text = JSON.stringify(next, null, 2) + '\n'
  if (existsSync(path) && (await readFile(path, 'utf8')) === text) continue
  await writeFile(path, text)
  console.log(`geschrieben: ${path} (${next.length})`)
}

// Sekundenwerte auswerten (Pulsverteilung, Bestwerte, Aufstieg): einmal pro Aktivität, neueste zuerst.
// Strava erlaubt 100 Abfragen pro Viertelstunde. Ältere Aktivitäten kommen darum über mehrere Läufe nach.
const MAX_STREAMS = 80
const STREAM_KEYS = 'time,heartrate,watts,distance,altitude,moving'
let fetched = 0
let missing = 0
let limited = false

/** Messreihen einer Aktivität; null = Strava hat keine, undefined = jetzt nicht abrufbar. */
async function fetchStreams(id) {
  const r = await fetch(`https://www.strava.com/api/v3/activities/${id}/streams?keys=${STREAM_KEYS}&key_by_type=true`, {
    headers: { Authorization: `Bearer ${access_token}` },
  })
  fetched++
  if (r.status === 404) return null
  if (!r.ok) {
    console.log(`Messreihen ${id}: ${r.status}`)
    limited = r.status === 429 || r.status === 401 || r.status === 403
    return undefined
  }
  return Object.fromEntries(Object.entries(await r.json()).map(([k, v]) => [k, v.data]))
}

for (const f of readdirSync('strava').filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort().reverse()) {
  const path = `strava/${f}`
  const list = JSON.parse(readFileSync(path, 'utf8'))
  let changed = 0
  for (const s of [...list].reverse()) {
    const e = s.endurance
    if (!e?.stravaId || e.statsV === statsVersion(s.type)) continue
    if (limited || fetched >= MAX_STREAMS) {
      missing++
      continue
    }
    const streams = await fetchStreams(e.stravaId)
    if (streams === undefined) {
      missing++
      continue
    }
    Object.assign(e, streams ? activityStats(streams, { ...e, type: s.type }) : { statsV: statsVersion(s.type) })
    changed++
  }
  if (!changed) continue
  await writeFile(path, JSON.stringify(list, null, 2) + '\n')
  console.log(`ausgewertet: ${path} (${changed})`)
}
console.log(missing ? `Noch ${missing} Aktivitäten ohne Auswertung, der nächste Lauf macht weiter.` : 'Alle Aktivitäten ausgewertet.')
