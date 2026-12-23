// Belastung und Ermüdung pro Muskelgruppe. Ein Modell mit festen Richtwerten, keine Messung.
import type { Region } from '../components/BodyMap'
import { addDays, fromISO, toISO } from './dates'
import { exKey, setsOf } from './exerciseLog'
import { EX_INFO } from './exerciseInfo'
import { exDef } from './exercises'
import { points } from './form'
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

/** Kraftsätze pro Muskel: die ersten zwei Zielmuskeln zählen voll, mitarbeitende halb. Links/rechts getrennt erfasst zählt als ein Satz. */
export function setsByRegion(s: Session): RegionValues {
  const out: RegionValues = {}
  if (s.type === 'campus') return out
  const byEx = new Map<string, number>()
  for (const e of doneExercises(s)) {
    const key = exKey(e)
    const def = exDef(key)
    if (!def || !['strength', 'core', 'knee', 'ankle'].includes(def.cat) || !EX_INFO[def.sketch ?? key]?.t.strength) continue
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
/** So viele Punkte gelten als volle Ermüdung, etwa eine harte Fingereinheit von einer Stunde. */
const FULL = 100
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

export interface Impulse {
  at: number
  v: RegionValues
  cardio: number
  s: Session
}
/** Reize der letzten 30 Tage und, falls mitgegeben, der kommenden Einheiten. */
export function impulses(sessions: Session[], cfg: AppConfig, now: number, planned: Session[] = []): Impulse[] {
  const from = addDays(toISO(new Date(now)), -30)
  return [...sessions.filter((s) => s.status === 'done' && s.date >= from), ...planned]
    // Erledigtes ohne Uhrzeit zählt spätestens ab jetzt, Geplantes frühestens
    .map((s) => ({ at: s.status === 'done' ? Math.min(endOf(s), now) : Math.max(endOf(s), now), v: sessionRegions(s, cfg), cardio: s.section === 'endurance' && s.type !== 'strength' ? points(s, cfg) : 0, s }))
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
