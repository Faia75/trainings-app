// Fünf Pulszonen: Grenzen je Sportart und Zeit pro Zone.
import type { AppConfig, HrZones, Session, SessionType } from './types'

export type Zone = 0 | 1 | 2 | 3 | 4 // Index, Anzeige Z1–Z5
export const ZONES: { key: string; label: string; name: string; hint: string; color: string }[] = [
  { key: 'z1', label: 'Z1', name: 'Erholung', hint: 'sehr locker, Aufwärmen, Pausen', color: '#60a5fa' },
  { key: 'z2', label: 'Z2', name: 'Grundlage', hint: 'locker, ganze Sätze sprechen geht', color: '#22c55e' },
  { key: 'z3', label: 'Z3', name: 'Tempo', hint: 'zügig, nur noch kurze Sätze', color: '#eab308' },
  { key: 'z4', label: 'Z4', name: 'Schwelle', hint: 'hart, etwa eine Stunde durchzuhalten', color: '#f97316' },
  { key: 'z5', label: 'Z5', name: 'VO₂max', hint: 'sehr hart, wenige Minuten', color: '#ef4444' },
]

/** Grenzen: bis z1 = Z1, bis easy = Z2, unter hard = Z3, bis z4 = Z4, darüber Z5. */
export interface ZoneLimits {
  z1: number
  easy: number
  hard: number
  z4: number
}

/**
 * Pulsgrenzen je Sportart. Ohne eigene Werte geschätzt: hart ab locker + 23, auf dem Velo rund 7 Schläge tiefer.
 * Z1 endet 20 Schläge unter Z2, Z4 umfasst 13 Schläge ab "hart".
 */
export function zoneLimits(type: SessionType, cfg: AppConfig): ZoneLimits {
  const full = (z: NonNullable<HrZones['foot']>, easy: number, hard: number): ZoneLimits => ({
    easy,
    hard,
    z1: Math.min(z.z1 ?? easy - 20, easy - 1),
    z4: Math.max(z.z4 ?? hard + 13, hard),
  })
  const f = cfg.hrZones?.foot ?? {}
  const footEasy = f.easy ?? cfg.hrEasyMax
  const footHard = f.hard ?? footEasy + 23
  if (type !== 'ride') return full(f, footEasy, footHard)
  const r = cfg.hrZones?.ride ?? {}
  return full(r, r.easy ?? footEasy - 7, r.hard ?? footHard - 7)
}

export const zoneOf = (hr: number, l: ZoneLimits): Zone => (hr <= l.z1 ? 0 : hr <= l.easy ? 1 : hr < l.hard ? 2 : hr <= l.z4 ? 3 : 4)
export const hrColor = (hr: number | undefined, l: ZoneLimits) => (hr ? ZONES[zoneOf(hr, l)].color : '#64748b')
/** Pulsbereiche als Text, z.B. "bis 130", "131–150", "ab 187". */
export const zoneRanges = (l: ZoneLimits) => [`bis ${l.z1}`, `${l.z1 + 1}–${l.easy}`, `${l.easy + 1}–${l.hard - 1}`, `${l.hard}–${l.z4}`, `ab ${l.z4 + 1}`]

/** Zonen aus dem Schwellenpuls (Grenzen nach Coggan: 68, 83, 95 und 105 %). */
export const zonesFromThreshold = (t: number): ZoneLimits => ({
  z1: Math.round(t * 0.68),
  easy: Math.round(t * 0.83),
  hard: Math.round(t * 0.95),
  z4: Math.round(t * 1.05),
})

/** "92:4,10,0" -> [[92, 4], [93, 10], [94, 0]] */
export function parseHrSec(text: string): [number, number][] {
  const [from, list] = text.split(':')
  return (list ?? '').split(',').map((s, i) => [Number(from) + i, Number(s)])
}

export interface ZoneTimes {
  min: number[] // Minuten in Z1–Z5
  total: number // Minuten mit Puls
  missing: number // Minuten ohne Puls
  from: 'sec' | 'laps' | 'avg' | 'none' // Sekundenwerte, Runden oder nur Durchschnittspuls
}

/** Zeit pro Pulszone: aus den Sekundenwerten, sonst aus den Runden, sonst alles in der Zone des Durchschnittspulses. */
export function zoneTimes(s: Session, cfg: AppConfig): ZoneTimes {
  const e = s.endurance
  const lim = zoneLimits(s.type, cfg)
  const min = [0, 0, 0, 0, 0]
  const total = e?.movingTimeMin ?? s.durationMin ?? 0
  if (e?.hrSec) {
    for (const [hr, sec] of parseHrSec(e.hrSec)) min[zoneOf(hr, lim)] += sec / 60
    const sum = min.reduce((a, b) => a + b, 0)
    if (sum > 0) return { min, total: sum, missing: 0, from: 'sec' }
  }
  const laps = (e?.laps ?? []).filter((l) => l.avgHr && l.sec > 0)
  const lapSec = laps.reduce((a, l) => a + l.sec, 0)
  if (laps.length > 1 && lapSec / 60 >= total * 0.7) {
    // auf die Gesamtdauer hochrechnen, falls einzelne Runden keinen Puls haben
    for (const l of laps) min[zoneOf(l.avgHr!, lim)] += (l.sec / lapSec) * total
    return { min, total, missing: 0, from: 'laps' }
  }
  if (e?.avgHr && total) {
    min[zoneOf(e.avgHr, lim)] = total
    return { min, total, missing: 0, from: 'avg' }
  }
  return { min, total: 0, missing: total, from: 'none' }
}

/** Zonenzeiten mehrerer Einheiten zusammenzählen. exact = Anteil (0–1) aus Sekundenwerten. */
export function sumZones(list: Session[], cfg: AppConfig) {
  const min = [0, 0, 0, 0, 0]
  let missing = 0
  let exact = 0
  for (const s of list) {
    const z = zoneTimes(s, cfg)
    z.min.forEach((m, i) => (min[i] += m))
    missing += z.missing
    if (z.from === 'sec') exact += z.total
  }
  const total = min.reduce((a, b) => a + b, 0)
  return { min, total, missing, exact: total ? exact / total : 0 }
}
