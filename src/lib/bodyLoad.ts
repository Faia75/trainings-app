// Belastung und Ermüdung pro Muskelgruppe. Ein Modell mit festen Richtwerten, keine Messung.
import type { Region } from '../components/BodyMap'
import { addDays, fromISO, toISO } from './dates'
import { exKey, setsOf } from './exerciseLog'
import { EX_INFO } from './exerciseInfo'
import { exDef, type ExCat } from './exercises'
import { points } from './form'
import type { DayCheck } from './readiness'
import { isWarmup } from './fingerSteps'
import { holdOfRep, loadedSec } from './hold'
import type { AppConfig, Exercise, Session, SessionType } from './types'

export type RegionValues = Partial<Record<Region, number>>

/** Wie stark eine Sportart die Muskeln fordert: 1 = Hauptarbeit, 0.3 = arbeitet mit. */
const CLIMB: RegionValues = { fingers: 1, 'forearm-flex': 1, lats: 0.7, 'upper-back': 0.6, biceps: 0.6, shoulder: 0.5, abs: 0.4, obliques: 0.4, 'forearm-ext': 0.4, glutes: 0.2, quad: 0.2, calf: 0.2 }
const WEIGHTS: Partial<Record<SessionType, RegionValues>> = {
  boulder: CLIMB,
  rope: CLIMB,
  board: { ...CLIMB, lats: 0.8, abs: 0.6, obliques: 0.5 },
  technique: CLIMB,
  campus: { fingers: 1, 'forearm-flex': 0.9, lats: 1, biceps: 0.9, 'upper-back': 0.7, shoulder: 0.7, abs: 0.4 },
  finger: { fingers: 1, 'forearm-flex': 1, 'forearm-ext': 0.3, shoulder: 0.2, lats: 0.2 },
  ride: { quad: 1, glutes: 0.8, hamstring: 0.5, calf: 0.5, 'lower-back': 0.3 },
  run: { calf: 1, quad: 0.8, hamstring: 0.7, glutes: 0.7, shin: 0.4, 'hip-flexor': 0.4 },
  xcski: { quad: 0.7, glutes: 0.8, lats: 0.7, triceps: 0.7, abs: 0.6, calf: 0.5, shoulder: 0.4, 'lower-back': 0.4, adductor: 0.4, hamstring: 0.4 },
  skitour: { quad: 1, glutes: 0.8, calf: 0.6, 'hip-flexor': 0.6, hamstring: 0.5, 'lower-back': 0.3, triceps: 0.2 },
  piste: { quad: 1, glutes: 0.6, adductor: 0.4, 'lower-back': 0.3 },
  hike: { quad: 0.9, glutes: 0.8, calf: 0.8, hamstring: 0.5, 'lower-back': 0.3 },
}

/** Punkte pro ernsthaftem Satz; Reha-Übungen sind bewusst leicht dosiert. */
const SET_POINTS = 8
const REHAB_SET_POINTS = 4

/** Übungen einer Einheit, die wirklich gemacht wurden (alles, falls nichts einzeln abgehakt ist). */
function doneExercises(s: Session): Exercise[] {
  const all = s.exercises ?? []
  const ticked = s.status === 'done' && all.some((e) => e.done)
  return ticked ? all.filter((e) => e.done) : all
}

/** Kategorien, deren Übungen als Kraftarbeit zählen. */
const TRAINING_CATS: ExCat[] = ['strength', 'core', 'knee', 'ankle']

/** Kraftsätze pro Muskel: die ersten zwei Zielmuskeln zählen voll, mitarbeitende halb. Links/rechts getrennt erfasst zählt als ein Satz. */
export function setsByRegion(s: Session): RegionValues {
  const out: RegionValues = {}
  if (s.type === 'campus') return out
  const byEx = new Map<string, number>()
  for (const e of doneExercises(s)) {
    const key = exKey(e)
    const def = exDef(key)
    if (!def || !TRAINING_CATS.includes(def.cat) || !EX_INFO[def.sketch ?? key]?.t.strength) continue
    byEx.set(key, Math.max(byEx.get(key) ?? 0, setsOf(e).length))
  }
  for (const [key, n] of byEx) {
    const info = EX_INFO[key] ?? EX_INFO[exDef(key)!.sketch!]
    info.t.strength!.forEach((r, i) => (out[r] = (out[r] ?? 0) + n * (i < 2 ? 1 : 0.5)))
  }
  return out
}

/** Belastungspunkte pro Muskel für eine Einheit. Leer, wenn unbekannt ist, was trainiert wurde. */
export function sessionRegions(s: Session, cfg: AppConfig): RegionValues {
  const w = WEIGHTS[s.type]
  if (w) {
    const p = points(s, cfg)
    return Object.fromEntries(Object.entries(w).map(([r, f]) => [r, p * f]))
  }
  const per = (s.section === 'health' ? REHAB_SET_POINTS : SET_POINTS) * ((s.rpe ?? 7) / 7)
  return Object.fromEntries(Object.entries(setsByRegion(s)).map(([r, n]) => [r, n * per]))
}

/** Sportarten ohne eigenen Typ, nach dem Strava-Namen. Nur fürs Muskelbild, nicht für die Ermüdung. */
const OTHER_SPORT: Record<string, RegionValues> = {
  Rowing: { quad: 0.8, glutes: 0.7, lats: 0.8, 'upper-back': 0.8, hamstring: 0.5, biceps: 0.5, 'lower-back': 0.5, abs: 0.4, 'forearm-flex': 0.4 },
  Swim: { lats: 1, shoulder: 0.9, triceps: 0.6, chest: 0.5, 'upper-back': 0.5, abs: 0.4, obliques: 0.4, glutes: 0.3 },
  InlineSkate: { quad: 0.9, glutes: 0.9, adductor: 0.6, hamstring: 0.4, calf: 0.4, 'lower-back': 0.4 },
}
/** Ab diesem Gewicht ist ein Muskel bei einer Sportart Hauptarbeit. */
const MAIN_FROM = 0.6

export interface SessionMuscles {
  main: Region[] // Hauptarbeit
  side: Region[] // arbeitet mit
  stretch: Region[]
  mobile: Region[]
  estimated: boolean // aus der Sportart geschätzt statt aus Übungen
  unknown: string[] // Übungen ohne Muskelzuordnung
}
/** Welche Muskeln eine Einheit trainiert hat, für das Bild am Ende eines erledigten Trainings. */
export function sessionMuscles(s: Session): SessionMuscles {
  const sport = WEIGHTS[s.type] ?? OTHER_SPORT[s.endurance?.sportType ?? '']
  const found = { main: new Set<Region>(), side: new Set<Region>(), stretch: new Set<Region>(), mobile: new Set<Region>() }
  const entries = (Object.entries(sport ?? {}) as [Region, number][]).sort((a, b) => b[1] - a[1])
  for (const [r, w] of entries) found[w >= MAIN_FROM ? 'main' : 'side'].add(r)
  const unknown = new Set<string>()
  for (const e of doneExercises(s)) {
    const key = exKey(e)
    const def = exDef(key)
    const t = def && EX_INFO[def.sketch ?? key]?.t
    if (!t) {
      unknown.add(e.name)
      continue
    }
    // Dehnen und Mobilisieren kräftigt nur nebenbei, das zählt wie bei der Belastung nicht als Training
    if (TRAINING_CATS.includes(def.cat)) t.strength?.forEach((r, i) => found[i < 2 ? 'main' : 'side'].add(r))
    t.stretch?.forEach((r) => found.stretch.add(r))
    t.mobile?.forEach((r) => found.mobile.add(r))
  }
  return {
    main: [...found.main],
    side: [...found.side].filter((r) => !found.main.has(r)),
    stretch: [...found.stretch],
    mobile: [...found.mobile],
    estimated: !!sport,
    unknown: sport ? [] : [...unknown], // bei Sportarten steckt die Arbeit schon in der Schätzung
  }
}

const addTo = (sum: RegionValues, v: RegionValues, f = 1) => {
  for (const [r, x] of Object.entries(v) as [Region, number][]) sum[r] = (sum[r] ?? 0) + x * f
}

export interface PeriodLoad {
  load: RegionValues
  unknown: number // Krafteinheiten ohne erkennbare Übungen
}

/** Summe pro Muskel in einem Zeitraum. strengthOnly: nur Kraftübungen, gezählt in Sätzen. */
export function periodLoad(sessions: Session[], cfg: AppConfig, from: string, to: string, strengthOnly = false): PeriodLoad {
  const load: RegionValues = {}
  let unknown = 0
  for (const s of sessions) {
    if (s.status !== 'done' || s.date < from || s.date > to) continue
    const v = strengthOnly ? setsByRegion(s) : sessionRegions(s, cfg)
    if (s.type === 'strength' && !Object.keys(v).length) unknown++
    addTo(load, v)
  }
  return { load, unknown }
}

// ---------- Ermüdung ----------
/** Zeitkonstante in Stunden: nach 48 h ist rund ein Viertel der Ermüdung übrig. */
const TAU_H = 36
/** So viele Punkte gelten ohne Anpassung als volle Ermüdung, etwa eine harte Fingereinheit von einer Stunde. */
const FULL = 100
/** Muskeln und Kreislauf vertragen mehr als Finger: voll müde etwa nach drei Stunden Ausdauer mit mittlerem Puls. */
const FULL_MUSCLE = 180
export const FRESH = 0.3
export const TIRED = 0.7
export type Tired = 'fresh' | 'some' | 'tired'
export const tiredState = (v: number): Tired => (v < FRESH ? 'fresh' : v < TIRED ? 'some' : 'tired')

/** Ende einer Einheit in ms. Ohne Uhrzeit gilt 18 Uhr. */
export function endOf(s: Session): number {
  const d = fromISO(s.date)
  const [h, m] = (s.time ?? '18:00').split(':').map(Number)
  d.setHours(h, m + (s.time ? (s.durationMin ?? 0) : 0), 0, 0)
  return d.getTime()
}

const cardioPoints = (s: Session, cfg: AppConfig) => (s.section === 'endurance' && s.type !== 'strength' ? points(s, cfg) : 0)

/** Punkte auf die persönliche Grenze umrechnen: 100 heisst danach wieder voll müde. */
function scale(v: RegionValues, limits?: Limits): RegionValues {
  if (!limits) return v
  return Object.fromEntries((Object.entries(v) as [Region, number][]).map(([r, x]) => [r, (x * FULL) / (limits[SYSTEM_OF.get(r) ?? 'legs'].full)]))
}

export interface Impulse {
  at: number
  v: RegionValues
  cardio: number
  s: Session
}
/** Reize der letzten 30 Tage und, falls mitgegeben, der kommenden Einheiten. */
export function impulses(sessions: Session[], cfg: AppConfig, now: number, planned: Session[] = [], limits?: Limits): Impulse[] {
  const from = addDays(toISO(new Date(now)), -30)
  return [...sessions.filter((s) => s.status === 'done' && s.date >= from), ...planned]
    // Erledigtes ohne Uhrzeit zählt spätestens ab jetzt, Geplantes frühestens
    .map((s) => ({ at: s.status === 'done' ? Math.min(endOf(s), now) : Math.max(endOf(s), now), v: scale(sessionRegions(s, cfg), limits), cardio: (cardioPoints(s, cfg) * FULL) / (limits?.cardio.full ?? FULL), s }))
    .sort((a, b) => a.at - b.at)
}

const decay = (at: number, now: number) => (at > now ? 0 : Math.exp(-(now - at) / 3_600_000 / TAU_H) / FULL)

/** Restliche Ermüdung pro Muskel zu einem Zeitpunkt: 0 = frisch, 1 = voll, kann nach mehreren harten Tagen darüber liegen. */
export function fatigueAt(list: Impulse[], now: number): RegionValues {
  const out: RegionValues = {}
  for (const i of list) addTo(out, i.v, decay(i.at, now))
  return out
}
export const cardioAt = (list: Impulse[], now: number) => list.reduce((a, i) => a + i.cardio * decay(i.at, now), 0)

/** Stunden, bis ein Wert ohne weiteres Training unter die Frisch-Grenze fällt. */
export const hoursToFresh = (v: number) => (v < FRESH ? 0 : TAU_H * Math.log(v / FRESH))

export type System = 'finger' | 'pull' | 'push' | 'core' | 'legs'
export const SYSTEMS: { key: System; label: string; short: string; regions: Region[] }[] = [
  { key: 'finger', label: 'Finger & Unterarme', short: 'Finger', regions: ['fingers', 'forearm-flex', 'forearm-ext'] },
  { key: 'pull', label: 'Rücken & Bizeps', short: 'Rücken', regions: ['lats', 'upper-back', 'biceps'] },
  { key: 'push', label: 'Schultern, Brust & Trizeps', short: 'Schultern', regions: ['shoulder', 'rotator-cuff', 'chest', 'triceps'] },
  { key: 'core', label: 'Rumpf', short: 'Rumpf', regions: ['abs', 'obliques', 'lower-back'] },
  { key: 'legs', label: 'Beine', short: 'Beine', regions: ['quad', 'glutes', 'hamstring', 'adductor', 'hip-flexor', 'calf', 'shin'] },
]
/** Der müdeste Muskel bestimmt, wie müde die Gruppe ist. */
export const systemValue = (v: RegionValues, k: System) => Math.max(0, ...SYSTEMS.find((s) => s.key === k)!.regions.map((r) => v[r] ?? 0))

/** Muskeln, die die Karte zeigt (ohne Gelenke und Nacken). */
export const MUSCLES: Region[] = [...new Set(SYSTEMS.flatMap((s) => s.regions))]

const SYSTEM_OF = new Map(SYSTEMS.flatMap((s) => s.regions.map((r) => [r, s.key] as const)))

// ---------- Persönliche Grenze ----------
/** Bei dieser Last pro Tag passt der Richtwert: rund zwei harte Einheiten pro Woche. */
const USUAL_PER_DAY = 28
/** Muskeln und Kreislauf passen sich in Wochen an, Sehnen und Ringbänder der Finger in Monaten. */
const ADAPT_DAYS = { muscle: 42, tendon: 90 }
/** Spielraum gegenüber dem Richtwert. Finger nach oben enger, damit volle Wochen die Sehnen nicht belastbarer aussehen lassen. */
const RANGE = { muscle: [0.9, 1.5], tendon: [0.8, 1.3] } as const
/** So lange gilt der Richtwert, danach wird über LEARN_DAYS schrittweise auf den eigenen Wert umgestellt. */
export const FIXED_DAYS = 84
const LEARN_DAYS = 56

export interface Limit {
  full: number // Punkte, ab denen die Gruppe als voll müde gilt
  rel: number // Anteil des Trainings daran: 1 = Richtwert, 1.2 = 20 % mehr
  own: number // 0 = noch Richtwert, 1 = ganz aus den eigenen Daten
  since?: string // erste Einheit, die zählt
}
export type Limits = Record<System | 'cardio', Limit>

/**
 * Wie viel Belastung verträgt eine Gruppe? Aus der durchschnittlichen Last pro Tag, neuere Wochen zählen mehr.
 * Die Wurzel dämpft: doppelte Last hebt die Grenze um rund 40 %. Finger, Oberkörper und Rumpf rechnen
 * erst ab der ersten in der App erfassten Klettereinheit, weil vorher das Bouldern fehlt.
 */
export function personalLimits(sessions: Session[], cfg: AppConfig, t: string): Limits {
  const done = sessions.filter((s) => s.status === 'done' && s.date <= t)
  const first = (f: (s: Session) => boolean) => done.reduce<string | undefined>((a, s) => (f(s) && (!a || s.date < a) ? s.date : a), undefined)
  const climb = first((s) => s.section === 'climbing' && s.source !== 'strava')
  const sport = first((s) => cardioPoints(s, cfg) > 0)
  const days = (d: string) => Math.round((fromISO(t).getTime() - fromISO(d).getTime()) / 86_400_000)
  const limit = (since: string | undefined, kind: 'muscle' | 'tendon', values: (s: Session) => number[]): Limit => {
    const n = since ? days(since) + 1 : 0
    const own = Math.max(0, Math.min(1, (n - FIXED_DAYS) / LEARN_DAYS))
    const base = kind === 'tendon' ? FULL : FULL_MUSCLE
    if (!own) return { full: base, rel: 1, own: 0, since }
    const tau = ADAPT_DAYS[kind]
    const sum: number[] = []
    for (const s of done) if (s.date >= since!) values(s).forEach((v, i) => (sum[i] = (sum[i] ?? 0) + v * Math.exp(-days(s.date) / tau)))
    // Durch die Summe der Gewichte geteilt, sonst sähe eine kurze Aufzeichnung wie wenig Training aus
    const weight = (1 - Math.exp(-n / tau)) / (1 - Math.exp(-1 / tau))
    const perDay = Math.max(0, ...sum) / weight
    const [lo, hi] = RANGE[kind]
    const rel = 1 + own * (Math.max(lo, Math.min(hi, Math.sqrt(perDay / USUAL_PER_DAY))) - 1)
    return { full: base * rel, rel, own, since }
  }
  const regions = new Map(done.map((s) => [s, sessionRegions(s, cfg)]))
  const system = (k: System) => {
    const list = SYSTEMS.find((s) => s.key === k)!.regions
    return limit(k === 'legs' ? sport : climb, k === 'finger' ? 'tendon' : 'muscle', (s) => list.map((r) => regions.get(s)![r] ?? 0))
  }
  return { finger: system('finger'), pull: system('pull'), push: system('push'), core: system('core'), legs: system('legs'), cardio: limit(sport, 'muscle', (s) => [cardioPoints(s, cfg)]) }
}

// ---------- Lernen aus dem Tages-Check ----------
/** Pro Tages-Check wird ein Fünftel der Abweichung ausgeglichen, nach rund zehn Checks ist sie fast weg. */
const LEARN = 0.2
const FEEL_RANGE = [0.7, 1.6]
/** Bereich der geschätzten Ermüdung, der zur Angabe passt: frisch, etwas müde, sehr müde. */
const FEEL_BAND = { 1: [0, FRESH], 2: [FRESH, TIRED], 3: [TIRED, Infinity] } as const

export interface Feel {
  factor: number // über 1 = verträgt mehr als geschätzt
  checks: number // ausgewertete Tages-Checks der letzten 90 Tage
}

/**
 * Vergleicht die angegebene Müdigkeit mit der Schätzung zum selben Zeitpunkt. Müdigkeit ist eine Angabe
 * für den ganzen Körper, darum zählt der Schnitt der zwei müdesten Gruppen. Finger bleiben aussen vor:
 * Sehnen und Ringbänder erholen sich langsamer, als es sich anfühlt.
 */
export function learnFeel(sessions: Session[], cfg: AppConfig, checks: Record<string, DayCheck>, limits: Limits, now: number): Feel {
  const from = addDays(toISO(new Date(now)), -90)
  let factor = 1
  let n = 0
  for (const [date, c] of Object.entries(checks).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!c.tired || date < from) continue
    // Ältere Checks ohne Uhrzeit: am Morgen, vor dem Training
    const at = endOf({ date, time: c.tiredAt ?? '08:00' } as Session)
    if (at > now) continue
    const list = impulses(sessions.filter((s) => s.date <= date && endOf(s) <= at), cfg, at, [], limits)
    const f = fatigueAt(list, at)
    const top = [...SYSTEMS.filter((s) => s.key !== 'finger').map((s) => systemValue(f, s.key)), cardioAt(list, at)].sort((a, b) => b - a)
    const v = (top[0] + top[1]) / 2 / factor
    n++
    const [lo, hi] = FEEL_BAND[c.tired]
    if (v >= lo && v <= hi) continue
    // Müde ohne Training davor oder nach schlechtem Schlaf: liegt nicht an der Belastung
    if (v < lo && (v < 0.1 || c.sleep === 3)) continue
    const miss = Math.max(0.5, Math.min(2, v / (v < lo ? lo : hi)))
    factor = Math.max(FEEL_RANGE[0], Math.min(FEEL_RANGE[1], factor * miss ** LEARN))
  }
  return { factor, checks: n }
}

/** Gelernten Faktor auf alle Grenzen ausser die der Finger anwenden. */
export const withFeel = (l: Limits, f: Feel): Limits =>
  Object.fromEntries(Object.entries(l).map(([k, x]) => [k, k === 'finger' ? x : { ...x, full: x.full * f.factor }])) as Limits

// ---------- Fingerkraft: Zeit unter Last nach Intensität ----------
export const FINGER_ZONES = [
  { key: 'f1', label: 'unter 50 %', name: 'leicht', from: 0 },
  { key: 'f2', label: '50–70 %', name: 'Kraftausdauer', from: 0.5 },
  { key: 'f3', label: '70–85 %', name: 'Kraft', from: 0.7 },
  { key: 'f4', label: 'ab 85 %', name: 'Maximalkraft', from: 0.85 },
]
/** Sekunden unter Last je Intensität, bezogen auf die Maximalkraft der Hand am selben Griff. */
export function fingerZoneSec(s: Session, mvc: (block: NonNullable<Session['finger']>['blocks'][number], hand: 'left' | 'right') => number | undefined) {
  const sec = [0, 0, 0, 0]
  let warmup = 0
  for (const r of s.finger?.results ?? []) {
    const b = s.finger!.blocks[r.block]
    if (!b) continue
    // Bis 22.12.2026 war durationSec die Länge des Zeitfensters: dann aus der Kurve zählen
    const time = r.holdSec === undefined && r.curve?.length ? loadedSec(r.curve) : r.durationSec
    const kg = holdOfRep(r, b)?.holdKg ?? r.avgKg
    if (isWarmup(b)) {
      warmup += time
      continue
    }
    for (const h of r.hand === 'left' || r.hand === 'right' ? [r.hand] : (['left', 'right'] as const)) {
      const ref = mvc(b, h)
      if (!ref) continue
      const pct = kg / (r.hand === h ? 1 : 2) / ref
      sec[pct >= 0.85 ? 3 : pct >= 0.7 ? 2 : pct >= 0.5 ? 1 : 0] += time
    }
  }
  return { sec, warmup }
}
