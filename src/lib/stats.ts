import { addDays, weekStart } from './dates'
import { refKey, refVals, refValue } from './fingerProfile'
import type { AppConfig, Intensity, Session, SessionType } from './types'

/** Ab dieser Relative Effort pro Stunde gilt eine Einheit als hart (Schätzung). */
export const RE_PER_HOUR_HARD = 40

export const isDone = (s: Session) => s.status === 'done'

/** Minuten pro Woche und Typ für die letzten n Wochen (inkl. aktueller). */
export function weeklyMinutes(sessions: Session[], weeks: number, endIso: string, filter: (s: Session) => boolean) {
  const end = weekStart(endIso)
  const starts = Array.from({ length: weeks }, (_, i) => addDays(end, -7 * (weeks - 1 - i)))
  const rows = starts.map((w) => ({ week: w, byType: {} as Partial<Record<SessionType, number>>, total: 0 }))
  const idx = new Map(starts.map((w, i) => [w, i]))
  for (const s of sessions) {
    if (!isDone(s) || !filter(s)) continue
    const i = idx.get(weekStart(s.date))
    if (i === undefined) continue
    const m = s.durationMin ?? 0
    rows[i].byType[s.type] = (rows[i].byType[s.type] ?? 0) + m
    rows[i].total += m
  }
  return rows
}

/** Pulsgrenzen je Sportart. Ohne eigene Werte geschätzt: hart ab locker + 23, auf dem Velo rund 7 Schläge tiefer. */
export function hrLimits(type: SessionType, cfg: AppConfig): { easy: number; hard: number } {
  const footEasy = cfg.hrZones?.foot?.easy ?? cfg.hrEasyMax
  const footHard = cfg.hrZones?.foot?.hard ?? footEasy + 23
  if (type !== 'ride') return { easy: footEasy, hard: footHard }
  return { easy: cfg.hrZones?.ride?.easy ?? footEasy - 7, hard: cfg.hrZones?.ride?.hard ?? footHard - 7 }
}

export interface ZoneMin {
  easy: number
  moderate: number
  hard: number
  unknown: number
  from: 'laps' | 'avg' | 'manual' | 'effort' | 'none' // woher die Aufteilung kommt
}

/** Minuten je Intensität: aus den Runden, sonst aus dem Durchschnittspuls, sonst geschätzt. */
export function zoneMinutes(s: Session, cfg: AppConfig): ZoneMin {
  const total = s.endurance?.movingTimeMin ?? s.durationMin ?? 0
  const z: ZoneMin = { easy: 0, moderate: 0, hard: 0, unknown: 0, from: 'none' }
  const lim = hrLimits(s.type, cfg)
  const zone = (hr: number): Intensity => (hr <= lim.easy ? 'easy' : hr >= lim.hard ? 'hard' : 'moderate')
  const laps = (s.endurance?.laps ?? []).filter((l) => l.avgHr && l.sec > 0)
  const lapSec = laps.reduce((a, l) => a + l.sec, 0)
  if (laps.length > 1 && lapSec / 60 >= total * 0.7) {
    // auf die Gesamtdauer hochrechnen, falls einzelne Runden keinen Puls haben
    for (const l of laps) z[zone(l.avgHr!)] += (l.sec / lapSec) * total
    return { ...z, from: 'laps' }
  }
  if (s.endurance?.avgHr) return { ...z, [zone(s.endurance.avgHr)]: total, from: 'avg' }
  if (s.intensity) return { ...z, [s.intensity]: total, from: 'manual' }
  // Ohne Puls: Schätzung über Strava Relative Effort pro Stunde
  const re = s.endurance?.relativeEffort
  if (re && total) return { ...z, [(re / total) * 60 >= RE_PER_HOUR_HARD ? 'hard' : 'easy']: total, from: 'effort' }
  return { ...z, unknown: total }
}

/** Intensität einer Ausdauereinheit: manuell gesetzt, sonst nach Zeit in den Pulszonen. */
export function enduranceIntensity(s: Session, cfg: AppConfig): Intensity | undefined {
  if (s.intensity) return s.intensity
  const z = zoneMinutes(s, cfg)
  const total = z.easy + z.moderate + z.hard
  if (!total) return undefined
  if (z.hard >= 10 || z.hard / total >= 0.25) return 'hard'
  return (z.moderate + z.hard) / total >= 0.25 ? 'moderate' : 'easy'
}

/**
 * Dichte-Faktor: Anteil "echter" Belastungszeit an der Session-Dauer.
 * Eine Board-Session hat kaum Leerlauf, beim Spass-Bouldern wird viel geschaut, getüftelt und pausiert.
 */
export const DENSITY: Partial<Record<SessionType, number>> = {
  board: 1,
  finger: 1,
  boulder: 0.6,
  rope: 0.6,
  strength: 0.8,
  technique: 0.5,
  mobility: 0.3,
  campus: 1,
  stretch: 0.2,
  prevention: 0.5,
  physio: 0.3,
  rehab: 0.3,
}

/** Übliche Anstrengung je Kategorie, wenn keine angegeben ist (Schätzung). */
const TYPE_RPE: Partial<Record<SessionType, number>> = {
  board: 8, campus: 8, finger: 7, boulder: 6, rope: 6, strength: 6, technique: 4, mobility: 2, stretch: 2, prevention: 4, physio: 3, rehab: 3,
}
const INTENSITY_RPE: Record<Intensity, number> = { easy: 3, moderate: 6, hard: 8 }

/** Anstrengung 1–10: angegeben, bei Ausdauer aus dem Puls gerechnet, sonst nach Kategorie geschätzt. */
export function rpeOf(s: Session, cfg: AppConfig): { rpe: number; from: 'given' | 'hr' | 'guess' } {
  if (s.rpe) return { rpe: s.rpe, from: 'given' }
  if (s.section === 'endurance') {
    const z = zoneMinutes(s, cfg)
    const total = z.easy + z.moderate + z.hard
    if (total) return { rpe: (z.easy * 3 + z.moderate * 5.5 + z.hard * 8) / total, from: z.from === 'laps' || z.from === 'avg' ? 'hr' : 'guess' }
  }
  return { rpe: s.intensity ? INTENSITY_RPE[s.intensity] : (TYPE_RPE[s.type] ?? 5), from: 'guess' }
}

/** Last einer Einheit: Minuten × Anstrengung × Dichte. */
export const sessionLoad = (s: Session, cfg: AppConfig) => (s.durationMin ?? 0) * rpeOf(s, cfg).rpe * (DENSITY[s.type] ?? 1)

export interface Load {
  acute: number // Last der letzten 7 Tage
  chronic: number // Wochenschnitt der letzten 28 Tage
  ratio: number | null
  known: number // Anteil der Last (0–1) mit angegebener oder gemessener Anstrengung
  days: number // Tage seit der ersten Einheit im Fenster (max. 28)
  ready: boolean // genug Daten für eine Einordnung
}

/**
 * Letzte 7 Tage im Vergleich zum Wochenschnitt der letzten 28 Tage.
 * Zeigt nur, ob du mehr oder weniger als gewohnt machst. Das Verletzungsrisiko lässt sich daraus nicht ablesen.
 */
export function acwr(sessions: Session[], endIso: string, filter: (s: Session) => boolean, cfg: AppConfig): Load {
  let acute = 0
  let chronic = 0
  let known = 0
  let first = ''
  const a0 = addDays(endIso, -6)
  const c0 = addDays(endIso, -27)
  for (const s of sessions) {
    if (!isDone(s) || !filter(s) || s.date > endIso) continue
    if (!first || s.date < first) first = s.date
    if (s.date < c0) continue
    const l = sessionLoad(s, cfg)
    chronic += l
    if (rpeOf(s, cfg).from !== 'guess') known += l
    if (s.date >= a0) acute += l
  }
  const share = chronic > 0 ? known / chronic : 0
  const days = first ? Math.min(28, Math.round((Date.parse(endIso) - Date.parse(first)) / 864e5) + 1) : 0
  chronic /= 4
  return { acute, chronic, ratio: chronic > 0 ? acute / chronic : null, known: share, days, ready: days >= 28 && share >= 0.7 }
}

/** Arbeit am Tindeq pro Woche und Hand: Haltezeit × Kraft, umgerechnet in Sekunden bei Maximalkraft. */
export function tindeqWork(sessions: Session[], weeks: number, endIso: string, cfg: AppConfig) {
  const end = weekStart(endIso)
  const rows = Array.from({ length: weeks }, (_, i) => ({ week: addDays(end, -7 * (weeks - 1 - i)), left: 0, right: 0 }))
  for (const s of sessions) {
    const f = s.finger
    if (!isDone(s) || !f?.results) continue
    const row = rows.find((r) => r.week === weekStart(s.date))
    if (!row) continue
    for (const r of f.results) {
      const b = f.blocks[r.block]
      if (!b) continue
      const ref = refVals(cfg.finger, refKey(b)) ?? cfg.finger
      const hands = r.hand === 'left' || r.hand === 'right' ? [r.hand] : (['left', 'right'] as const)
      for (const h of hands) {
        const mvc = refValue(ref, 'mvc', h) ?? refValue(cfg.finger, 'mvc', h)
        if (mvc) row[h] += (r.avgKg / hands.length / mvc) * r.durationSec
      }
    }
  }
  return rows
}

/** Grad-Sortierung für Fontainebleau (6a..8c+) und V-Skala. */
export function gradeValue(g: string) {
  const v = /^v(\d+)/i.exec(g.trim())
  if (v) return Number(v[1]) * 3 + 10
  const f = /^(\d)([abc])(\+?)/i.exec(g.trim())
  if (f) return Number(f[1]) * 6 + 'abc'.indexOf(f[2].toLowerCase()) * 2 + (f[3] ? 1 : 0)
  return 0
}
