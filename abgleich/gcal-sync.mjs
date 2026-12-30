// Spiegelt geplante Trainings in einen Google-Kalender (nur Richtung App -> Kalender).
//
// Secrets (GitHub -> Settings -> Secrets and variables -> Actions):
//   GOOGLE_SA_KEY   JSON-Schlüssel eines Google-Dienstkontos (Service Account)
//   GCAL_ID         Kalender-ID des Kalenders "Training" (mit dem Dienstkonto geteilt,
//                   Berechtigung "Änderungen an Terminen vornehmen")
//
// Regeln:
//   - Einheiten ohne Uhrzeit -> Ganztagestermin; mit Uhrzeit (time) -> Termin mit Dauer (durationMin, sonst 60 min)
//   - Jede Einheit hat eine feste Termin-ID (aus der Session-id) -> keine Duplikate, Änderungen werden übernommen
//   - Gestrichene Einheiten werden im Kalender gelöscht (nur Termine, die dieses Skript angelegt hat)
//   - Erledigt (in der App oder passende Aktivität von Strava am selben Tag) -> "✓ " vor dem Titel

import { createSign, createHash } from 'node:crypto'
import { readFileSync, readdirSync, existsSync } from 'node:fs'

const KEY = process.env.GOOGLE_SA_KEY
const CAL = process.env.GCAL_ID
if (!KEY || !CAL) {
  console.log('GOOGLE_SA_KEY oder GCAL_ID fehlt – Kalender-Sync übersprungen.')
  process.exit(0)
}
const TZ = 'Europe/Zurich'
const PAST_DAYS = 30 // so weit zurück werden Termine gepflegt

// ---------- Google-Zugang über Dienstkonto (JWT) ----------
const sa = JSON.parse(KEY)
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
async function token() {
  const now = Math.floor(Date.now() / 1000)
  const head = b64({ alg: 'RS256', typ: 'JWT' })
  const claim = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key, 'base64url')
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
  })
  if (!r.ok) throw new Error(`Google-Login fehlgeschlagen: ${r.status} ${await r.text()}`)
  return (await r.json()).access_token
}
const AT = await token()
const BASE = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CAL)}/events`
async function api(method, url, body) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { method, headers: { authorization: `Bearer ${AT}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    if (r.status === 403 || r.status === 429 || r.status >= 500) {
      const t = await r.text()
      if (r.status === 403 && !/rate/i.test(t)) throw new Error(`${method} ${r.status}: ${t}`)
      await new Promise((s) => setTimeout(s, 1000 * 2 ** i))
      continue
    }
    return r
  }
  throw new Error(`${method} ${url}: zu viele Versuche`)
}

// ---------- Daten lesen ----------
const readDir = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(`${d}/${f}`, 'utf8'))) : [])
// noCalendar: Einheit nicht in den Google-Kalender (z.B. Physio-Termine, die schon im eigenen Kalender stehen)
const own = readDir('sessions').filter((s) => !s.noCalendar)
const strava = readDir('strava')
const iso = (d) => d.toISOString().slice(0, 10)
const addDays = (s, n) => {
  const d = new Date(`${s}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date())
const from = addDays(today, -PAST_DAYS)

// Geplant = aus einem Plan (planId) oder Status geplant/ausgelassen
const plan = own.filter((s) => s.date >= from && (s.planId || s.status === 'planned' || s.status === 'skipped'))
const doneAll = [...own, ...strava].filter((s) => s.status === 'done' && !s.planId)
const used = new Set()
const isDone = (p) => {
  if (p.status === 'done') return true
  const d = doneAll.find((x) => !used.has(x.id) && x.date === p.date && x.type === p.type)
  if (d) used.add(d.id)
  return !!d
}

// ---------- Termin aus Einheit ----------
const ICON = { boulder: '🧗', board: '🟥', finger: '✋', campus: '🪜', technique: '🎯', rope: '🪢', strength: '🏋️', ride: '🚴', run: '🏃', xcski: '⛷️', skitour: '🎿', piste: '🚡', hike: '🥾', other: '⏱️', mobility: '🧘', stretch: '🤸', prevention: '🛡️', physio: '🩺', rehab: '🦵' }
// Nur Dauer und Link: Plantext und Übungen (Schmerz, Reha) bleiben in der App, auch wenn der Kalender geteilt ist
const APP_URL = 'https://faia75.github.io/trainings-app/#/s/'
const details = (s) => [s.durationMin && `${s.durationMin} min`, `Öffnen: ${APP_URL}${encodeURIComponent(s.id)}`, '', 'Aus der Trainings-App – Änderungen bitte in der App machen.'].filter((x) => x !== undefined && x !== 0).join('\n')

// Termin-ID: Google erlaubt Zeichen a–v und 0–9 -> Hex-Hash passt
const eventId = (s) => 'ta' + createHash('sha1').update(s.id).digest('hex')

function toEvent(s) {
  const done = isDone(s)
  const ev = {
    id: eventId(s),
    status: 'confirmed',
    summary: `${done ? '✓ ' : s.status === 'skipped' ? '✗ ' : ''}${ICON[s.type] ?? ''} ${s.title}`.trim(),
    description: details(s),
    transparency: 'transparent', // blockiert keine Zeit für Ganztagestermine / Verfügbarkeit
    extendedProperties: { private: { ta: '1', session: s.id } },
    reminders: { useDefault: false, overrides: [] },
  }
  if (s.time) {
    const end = new Date(`${s.date}T${s.time}:00Z`)
    end.setUTCMinutes(end.getUTCMinutes() + (s.durationMin || 60))
    const e = end.toISOString()
    ev.start = { dateTime: `${s.date}T${s.time}:00`, timeZone: TZ }
    ev.end = { dateTime: `${e.slice(0, 10)}T${e.slice(11, 16)}:00`, timeZone: TZ }
    ev.transparency = 'opaque'
  } else {
    ev.start = { date: s.date }
    ev.end = { date: addDays(s.date, 1) }
  }
  return ev
}

// ---------- Abgleich ----------
const want = new Map(plan.map((s) => [eventId(s), toEvent(s)]))

// Vorhandene, von uns angelegte Termine laden
const have = new Map()
let pageToken
do {
  const q = new URLSearchParams({ privateExtendedProperty: 'ta=1', timeMin: `${from}T00:00:00Z`, maxResults: '2500', showDeleted: 'true', singleEvents: 'true' })
  if (pageToken) q.set('pageToken', pageToken)
  const r = await api('GET', `${BASE}?${q}`)
  if (!r.ok) throw new Error(`Kalender lesen: ${r.status} ${await r.text()}`)
  const j = await r.json()
  for (const e of j.items ?? []) have.set(e.id, e)
  pageToken = j.nextPageToken
} while (pageToken)

const same = (a, b) =>
  b.status !== 'cancelled' &&
  a.summary === b.summary &&
  (a.description ?? '') === (b.description ?? '') &&
  !b.colorId &&
  JSON.stringify(a.start.date ?? a.start.dateTime.slice(0, 16)) === JSON.stringify(b.start.date ?? b.start.dateTime?.slice(0, 16)) &&
  JSON.stringify(a.end.date ?? a.end.dateTime.slice(0, 16)) === JSON.stringify(b.end.date ?? b.end.dateTime?.slice(0, 16))

let created = 0, updated = 0, deleted = 0
for (const [id, ev] of want) {
  const cur = have.get(id)
  if (cur && same(ev, cur)) continue
  let r
  if (cur) r = await api('PUT', `${BASE}/${id}`, ev)
  else {
    r = await api('POST', BASE, ev)
    // Termin existiert schon (z.B. früher gelöscht und nicht gelistet) -> überschreiben
    if (r.status === 409) r = await api('PUT', `${BASE}/${id}`, ev)
  }
  if (!r.ok) throw new Error(`Termin ${ev.summary} (${ev.start.date ?? ev.start.dateTime}): ${r.status} ${await r.text()}`)
  cur ? updated++ : created++
}
for (const [id, e] of have) {
  if (want.has(id) || e.status === 'cancelled') continue
  const r = await api('DELETE', `${BASE}/${id}`)
  if (!r.ok && r.status !== 410 && r.status !== 404) throw new Error(`Löschen ${e.summary}: ${r.status}`)
  deleted++
}
console.log(`Kalender-Sync: ${want.size} Einheiten, ${created} neu, ${updated} geändert, ${deleted} gelöscht.`)
