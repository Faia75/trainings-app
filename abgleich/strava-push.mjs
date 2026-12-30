// Lädt erledigte App-Einheiten (sessions/*.json) zu Strava hoch.
// Läuft als GitHub Action im Daten-Repo (siehe README.md hier).
// Benötigte Secrets: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN (mit Scope activity:write)
//
// - Kraft, Finger, Campus und Reha mit Übungen: JSON-Upload als Krafttraining (WeightTraining) mit Sätzen,
//   damit Strava die Übungen im Workout-Log zeigt und, wenn möglich, die Muskelkarte zeichnet.
// - Bouldern, Board, Seil, Technik: manuelle Aktivität "Klettern" (RockClimbing) mit Beschreibung.
// - Physio/Mobilität ohne Übungen: manuelle Aktivität "Workout".
// - Welche Kategorien hochgehen, steht in den Einstellungen der App (config.json "strava", Einstellungen → Strava-Upload).
//   Standard: Ausdauer (kommt schon von Garmin), Physio und reine Blackroll-Einheiten nicht, alles andere schon.
//   Eine Einheit mit "strava": true/false übersteuert die Kategorie. Einträge von Strava selbst gehen nie zurück.
// - Jede Einheit geht nur einmal hoch. strava-pushed.json merkt sich Einheit -> Strava-Aktivität,
//   damit der Strava-Sync die eigenen Uploads nicht als Doppel zurückholt.
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN } = process.env
const DRY = process.env.DRY_RUN === '1'
// Erst ab Start des Uploads (14.12.2026); ältere Einheiten bleiben nur in der App.
const SINCE = process.env.SINCE || '2026-12-14'
const TZ = 'Europe/Zurich'
const PUSHED_FILE = 'strava-pushed.json'

if (!DRY && (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_REFRESH_TOKEN)) {
  console.log('Strava-Secrets fehlen, Upload übersprungen.')
  process.exit(0)
}

const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback)
const pushed = readJson(PUSHED_FILE, {})

// ---------- Welche Einheiten? ----------
const today = new Date().toLocaleDateString('sv-SE', { timeZone: TZ })
const sessions = readdirSync('sessions')
  .filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
  .flatMap((f) => readJson(`sessions/${f}`, []))
const stravaDone = readdirSync('strava')
  .filter((f) => /^\d{4}-\d{2}\.json$/.test(f) && f.slice(0, 7) >= SINCE.slice(0, 7))
  .flatMap((f) => readJson(`strava/${f}`, []))

const isBlackrollOnly = (s) =>
  /blackroll|faszienroll|foam/i.test(`${s.id} ${s.title}`) && !(s.exercises ?? []).some((e) => !/blackroll|roll/i.test(e.name))

// Einstellung aus der App (gleiche Regeln wie trainings-app src/lib/strava.ts)
const stravaCfg = readJson('config.json', {}).strava ?? {}
const DEFAULT_OFF = ['ride', 'run', 'xcski', 'skitour', 'piste', 'hike', 'other', 'physio']
const typeOn = (t) => stravaCfg.types?.[t] ?? !DEFAULT_OFF.includes(t)
const wantsUpload = (s) => s.strava ?? (typeOn(s.type) && !((stravaCfg.skipBlackroll ?? true) && isBlackrollOnly(s)) && !s.habit)

// Gleiche Kletter-/Krafteinheit schon von Garmin auf Strava? Dann nicht doppelt hochladen.
const CLIMB_SAME = { boulder: ['boulder', 'rope'], rope: ['boulder', 'rope'], board: ['boulder', 'rope'], strength: ['strength'] }
const alreadyOnStrava = (s) =>
  (CLIMB_SAME[s.type] ?? []).length > 0 &&
  stravaDone.some((a) => a.date === s.date && CLIMB_SAME[s.type].includes(a.type) && !Object.values(pushed).some((p) => p.activityId === a.endurance?.stravaId))

const todo = sessions.filter(
  (s) =>
    s.status === 'done' &&
    s.source !== 'strava' &&
    s.date >= SINCE &&
    s.date <= today &&
    (!pushed[s.id] || s.id === process.env.REPUSH) &&
    (wantsUpload(s) || s.id === process.env.REPUSH),
)
console.log(`${todo.length} Einheit(en) zum Hochladen.`)

// Nur Berechtigung prüfen: leere Aktivität anlegen ergibt 401 (kein activity:write) oder 400 (Recht vorhanden).
// Dabei entsteht keine Aktivität.
if (process.env.CHECK_SCOPE === '1') {
  const tr = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: STRAVA_CLIENT_ID, client_secret: STRAVA_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: STRAVA_REFRESH_TOKEN }),
  })
  const tj = await tr.json()
  // Nur Status und Fehlermeldung ausgeben, nie die Tokens
  console.log(`Token-Erneuerung: ${tr.status}${tj.access_token ? ' ok' : ` ${JSON.stringify(tj.errors ?? tj.message)}`}`)
  const access_token = tj.access_token
  const r = await fetch('https://www.strava.com/api/v3/activities', { method: 'POST', headers: { Authorization: `Bearer ${access_token}` } })
  console.log(r.status === 401 ? `Scope activity:write FEHLT (${r.status})` : `Scope activity:write vorhanden (Testantwort ${r.status})`, await r.text())
  process.exit(0)
}
if (!todo.length) process.exit(0)

// ---------- Übungen -> Strava exercise_type ----------
const EXERCISE_MAP = [
  [/reverse\s*nordic|sissy/i, 'SISSY_SQUAT'], // Quadrizeps exzentrisch, kniend
  [/nordic/i, 'NORDIC_CURL'],
  [/step.?down/i, 'STEP_DOWN'],
  [/step.?up/i, 'STEP_UP'],
  [/spanish\s*squat|wall\s*sit|wandsitz/i, 'WALL_SIT'],
  [/leg\s*ext|beinstreck/i, 'MACHINE_LEG_EXTENSION'],
  [/split\s*squat|bulgar/i, 'DUMBBELL_SPLIT_SQUAT'],
  [/lateral\s*lunge|seitl.*ausfall/i, 'LATERAL_LUNGE'],
  [/lunge|ausfallschritt/i, 'LUNGE_GENERIC'],
  [/squat|kniebeuge/i, 'SQUAT_GENERIC'],
  [/deadlift|kreuzheben|rdl/i, 'DEADLIFT_GENERIC'],
  [/leg\s*curl|beinbeuger/i, 'LEG_CURL_GENERIC'],
  [/tib(ialis)?.?raise/i, 'TIBIALIS_RAISE'],
  [/calf|wade/i, 'CALF_RAISE_GENERIC'],
  [/hip\s*thrust|glute\s*bridge|bridge|br[üu]cke/i, 'HIP_RAISE_GENERIC'],
  [/copenhagen/i, 'SL_COPENHAGEN_PLANK'],
  [/side\s*plank|seitst[üu]tz/i, 'SIDE_PLANK'],
  [/plank|unterarmst[üu]tz/i, 'PLANK_GENERIC'],
  [/hanging\s*leg|beinheben/i, 'HANGING_LEG_RAISE'],
  [/front\s*lever|core|rumpf/i, 'CORE_GENERIC'],
  [/pull.?up|klimmz/i, 'PULL_UP_GENERIC'],
  [/push.?up|liegest[üu]tz/i, 'PUSH_UP_GENERIC'],
  [/dip/i, 'TRICEP_DIP'],
  [/press|dr[üu]cken/i, 'SHOULDER_PRESS_GENERIC'],
  [/row|rudern/i, 'ROW_GENERIC'],
  [/wrist|handgelenk|unterarm/i, 'DUMBBELL_WRIST_CURL'],
  [/hang|crimp|finger|block/i, 'DEAD_HANG'],
  [/dehn|stretch|mobil/i, 'STRETCH'],
  [/warm|aufw[äa]rm/i, 'WARM_UP_GENERIC'],
]
const exerciseType = (name) => EXERCISE_MAP.find(([re]) => re.test(name))?.[1] ?? 'TOTAL_BODY_GENERIC'
const parseKg = (load) => {
  const m = /([+-]?\d+(?:[.,]\d+)?)\s*kg/i.exec(load ?? '')
  return m ? Number(m[1].replace(',', '.')) : undefined
}

// Übung, die Strava den Unterarmen zuordnet (für Campus-Sätze)
const FOREARM_TYPE = 'DUMBBELL_WRIST_CURL'

function buildSets(s) {
  const sets = []
  // Campus: nur die tatsächlich gemachten Sätze zählen, nicht die Plan-Beschreibung
  const exercises = s.campus?.entries?.length ? [] : s.exercises ?? []
  for (const e of exercises) {
    if (e.done === false) continue
    // App-Übungen aus der Bibliothek bringen ihren Strava-Typ mit, sonst nach Namen zuordnen
    const type = e.stravaType || exerciseType(e.name)
    if (e.setsDetail?.length) {
      for (const x of e.setsDetail) sets.push(clean({ exercise_type: type, repetitions: x.reps, duration: x.sec, weight: x.kg && x.kg > 0 ? x.kg : undefined }))
      continue
    }
    const n = Math.max(1, e.sets ?? 1)
    const kg = parseKg(e.load)
    for (let i = 0; i < n; i++)
      sets.push(clean({ exercise_type: type, repetitions: e.reps, duration: e.durationSec, weight: kg && kg > 0 ? kg : undefined }))
  }
  // Fingerkraft (Hangboard / Crimpblock): je Satz ein Eintrag mit der Hängezeit aller Wiederholungen
  for (const b of s.finger?.blocks ?? []) {
    const hands = b.hand === 'each' || b.hand === 'eachSet' ? 2 : 1
    for (let i = 0; i < b.sets * hands; i++) {
      const kg = b.mode === 'lift' ? (hands === 2 ? (i % 2 ? b.kgR : b.kgL) : b.kgL ?? b.kgR) : b.addedKg
      sets.push(clean({ exercise_type: 'DEAD_HANG', repetitions: b.reps, duration: b.hangSec * b.reps, weight: kg && kg > 0 ? kg : undefined }))
    }
  }
  // Campusboard: jeder Satz = explosiver Zug ohne Füsse -> Klimmzug (Lat, Bizeps), Wdh. = Züge.
  // Strava ordnet Klimmzügen keine Unterarme zu, obwohl Campus vor allem die Fingerbeuger belastet.
  // Darum je Satz ein zusätzlicher Unterarm-Eintrag (bewusst künstlich).
  for (const c of s.campus?.entries ?? []) {
    const moves = Math.max(1, (c.seq.length - 1) * Math.max(1, c.reps))
    sets.push({ exercise_type: 'PULL_UP_GENERIC', repetitions: moves })
    sets.push({ exercise_type: FOREARM_TYPE, repetitions: moves })
  }
  return sets
}

// ---------- Beschreibung ----------
const STEEP = { slab: 'Platte', vertical: 'senkrecht', slight: 'leicht überhängend', overhang: 'überhängend' }
function describe(s) {
  const lines = []
  if (s.board) lines.push(`${s.board.name}${s.board.angle ? ` ${s.board.angle}°` : ''}`)
  if (s.problems?.length) {
    const sent = s.problems.filter((p) => p.sent).length
    lines.push(`${s.problems.length} Boulder/Routen, ${sent} geschafft`)
    for (const p of s.problems.slice(0, 25)) {
      const res = p.result === 'blocks' ? `top mit ${p.blocks ?? 1} ${(p.blocks ?? 1) === 1 ? 'Block' : 'Blocks'}` : p.result ?? (p.sent ? 'top' : 'project')
      lines.push(`• ${[p.color, p.grade, p.steepness && STEEP[p.steepness], res, p.attempts ? `${p.attempts} Vers.` : '', p.tags?.join(', ')].filter(Boolean).join(' · ')}`)
    }
  }
  for (const e of s.campus?.entries?.length ? [] : s.exercises ?? []) {
    if (e.done === false) continue
    if (e.setsDetail?.length) {
      lines.push(`• ${e.name}: ${e.setsDetail.map((x) => `${x.kg ? `${x.kg} kg × ` : ''}${x.sec !== undefined ? `${x.sec} s` : (x.reps ?? '–')}`).join(', ')}`)
      continue
    }
    const dose = e.durationSec && (e.sets ?? 1) <= 2 ? `${e.durationSec}s${e.sets === 2 ? ' je Seite' : ''}` : e.sets ? `${e.sets}×${e.reps ?? (e.durationSec ? `${e.durationSec}s` : '')}` : ''
    lines.push(`• ${e.name}${dose ? ` ${dose}` : ''}${e.load ? ` (${e.load})` : ''}`)
  }
  for (const b of s.finger?.blocks ?? []) {
    const load = b.mode === 'lift' ? `L ${b.kgL ?? 0} / R ${b.kgR ?? 0} kg` : b.addedKg ? `${b.addedKg > 0 ? '+' : ''}${b.addedKg} kg` : ''
    lines.push(`• ${b.name}: ${b.sets}×${b.reps}, ${b.hangSec}s/${b.restSec}s${b.edgeMm ? `, ${b.edgeMm} mm` : ''}${load ? `, ${load}` : ''}`)
  }
  // Campus: gleiche Sequenzen zusammenfassen, z.B. "1-4-6 ×5 (R/L abwechselnd)"
  const groups = []
  for (const c of s.campus?.entries ?? []) {
    const key = `${c.seq.join('-')}|${c.rung ?? ''}`
    const g = groups.at(-1)
    if (g && g.key === key) (g.n++, (g.bad += c.ok ? 0 : 1))
    else groups.push({ key, seq: c.seq.join('-'), rung: c.rung, n: 1, bad: c.ok ? 0 : 1 })
  }
  for (const g of groups) lines.push(`• Campus ${g.seq} ×${g.n}${g.rung ? ` (${g.rung})` : ''}${g.bad ? `, ${g.bad} nicht sauber` : ''}`)
  if (groups.length) lines.push('(Unterarm-Sätze nur für die Muskelkarte: Campus belastet die Fingerbeuger)')
  // Privat bleibt privat: Plantext, RPE, Ort und Schmerz gehen nie mit, die eigene Notiz nur auf ausdrücklichen Wunsch
  if (s.stravaNote === true && s.comment) lines.push('', s.comment)
  lines.push('', 'Aus der Trainings-App')
  return lines.join('\n')
}

// ---------- Zeit ----------
function offsetSec(date, time) {
  const d = new Date(`${date}T${time}:00Z`)
  const local = new Date(d.toLocaleString('en-US', { timeZone: TZ }))
  const utc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }))
  return Math.round((local - utc) / 1000)
}
function startOf(s) {
  // Ohne Uhrzeit: 18:00 als Platzhalter (Strava braucht eine Startzeit)
  const time = s.time ?? '18:00'
  const off = offsetSec(s.date, time)
  const utc = new Date(Date.parse(`${s.date}T${time}:00Z`) - off * 1000)
  return { local: `${s.date}T${time}:00`, utcIso: utc.toISOString().replace('.000', ''), off }
}

function clean(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

const CLIMB_TYPES = new Set(['boulder', 'board', 'rope', 'technique'])
// Ausdauer nur, wenn in der App eingeschaltet (sonst kommt sie von Garmin)
const ENDURANCE_SPORT = { ride: 'Ride', run: 'Run', xcski: 'NordicSki', skitour: 'BackcountrySki', piste: 'AlpineSki', hike: 'Hike', other: 'Workout' }
function plan(s) {
  if (s.section === 'endurance' && ENDURANCE_SPORT[s.type]) return { kind: 'manual', sport: ENDURANCE_SPORT[s.type] }
  const sets = buildSets(s)
  // Mobilität/Dehnen als Workout (Yoga erlaubt keine Übungsliste), Kraft und Rumpf als Krafttraining
  if (!CLIMB_TYPES.has(s.type) && sets.length) return { kind: 'upload', sport: s.section === 'health' ? 'Workout' : 'WeightTraining', sets }
  if (CLIMB_TYPES.has(s.type)) return { kind: 'manual', sport: 'RockClimbing' }
  return { kind: 'manual', sport: s.type === 'strength' || s.type === 'campus' || s.type === 'finger' ? 'WeightTraining' : 'Workout' }
}

// ---------- Strava ----------
let token
async function auth() {
  const r = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: STRAVA_CLIENT_ID, client_secret: STRAVA_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: STRAVA_REFRESH_TOKEN }),
  })
  if (!r.ok) throw new Error(`Strava-Token: ${r.status} ${await r.text()}`)
  token = (await r.json()).access_token
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
class ScopeError extends Error {}

async function api(path, init) {
  const r = await fetch(`https://www.strava.com/api/v3${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } })
  const text = await r.text()
  if (r.status === 401 && /activity:write|permission|Authorization Error/i.test(text)) throw new ScopeError(text)
  if (!r.ok) throw new Error(`${path}: ${r.status} ${text}`)
  return JSON.parse(text)
}

async function uploadJson(s, p) {
  const st = startOf(s)
  const elapsed = Math.max(60, (s.durationMin ?? 20) * 60)
  const body = { version: '1.0', start_time: st.utcIso, utc_offset: st.off, elapsed_time: elapsed, creator: { name: 'Trainings-App' }, sets: p.sets }
  const form = new FormData()
  form.append('file', new Blob([JSON.stringify(body)], { type: 'application/json' }), `${s.id}.json`)
  form.append('data_type', 'json')
  form.append('sport_type', p.sport)
  form.append('name', s.title)
  form.append('description', describe(s))
  form.append('external_id', `ta-${s.id}${s.id === process.env.REPUSH ? `-${Date.now()}` : ''}`)
  let up = await api('/uploads', { method: 'POST', body: form })
  for (let i = 0; i < 15 && !up.activity_id && !up.error; i++) {
    await sleep(2000)
    up = await api(`/uploads/${up.id_str ?? up.id}`)
  }
  if (up.error) {
    const dup = /duplicate of .*?(\d{6,})/i.exec(up.error)
    if (dup) return { activityId: Number(dup[1]), note: 'schon vorhanden' }
    throw new Error(`Upload ${s.id}: ${up.error}`)
  }
  if (!up.activity_id) throw new Error(`Upload ${s.id}: keine Aktivität nach 30 s (${up.status})`)
  return { activityId: up.activity_id }
}

async function createManual(s, p) {
  const st = startOf(s)
  const a = await api('/activities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: s.title,
      sport_type: p.sport,
      start_date_local: st.local,
      elapsed_time: Math.max(60, (s.durationMin ?? 60) * 60),
      description: describe(s),
    }),
  })
  return { activityId: a.id }
}

// ---------- Los ----------
if (!DRY) await auth()
let changed = false
for (const s of todo) {
  const p = plan(s)
  if (alreadyOnStrava(s)) {
    console.log(`= ${s.date} ${s.title}: schon von Garmin auf Strava, nicht doppelt hochgeladen`)
    pushed[s.id] = { skipped: 'schon auf Strava', at: new Date().toISOString() }
    changed = true
    continue
  }
  if (DRY) {
    console.log(`[Test] ${s.date} ${s.title} -> ${p.kind} ${p.sport}${p.sets ? ` (${p.sets.length} Sätze: ${[...new Set(p.sets.map((x) => x.exercise_type))].join(', ')})` : ''}`)
    console.log(describe(s).replace(/^/gm, '    '))
    continue
  }
  try {
    const res = p.kind === 'upload' ? await uploadJson(s, p) : await createManual(s, p)
    pushed[s.id] = { activityId: res.activityId, sport: p.sport, kind: p.kind, at: new Date().toISOString(), ...(res.note ? { note: res.note } : {}) }
    changed = true
    console.log(`↑ ${s.date} ${s.title} -> https://www.strava.com/activities/${res.activityId}`)
  } catch (e) {
    if (e instanceof ScopeError) {
      console.log('Strava erlaubt das Hochladen noch nicht: Der Refresh-Token braucht den Scope activity:write. Siehe README, Abschnitt "Upload zu Strava".')
      break
    }
    console.error(`${s.date} ${s.title}: ${e.message}`)
    process.exitCode = 1
  }
}

if (changed) {
  const sorted = Object.fromEntries(Object.entries(pushed).sort(([a], [b]) => a.localeCompare(b)))
  await writeFile(PUSHED_FILE, JSON.stringify(sorted, null, 2) + '\n')
  console.log(`geschrieben: ${PUSHED_FILE}`)
}
