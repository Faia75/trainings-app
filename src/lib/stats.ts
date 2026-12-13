import { addDays, weekStart } from './dates'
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

/** Intensität einer Ausdauereinheit: manuell gesetzt, sonst über Durchschnittspuls. */
export function enduranceIntensity(s: Session, cfg: AppConfig): Intensity | undefined {
  if (s.intensity) return s.intensity
  const hr = s.endurance?.avgHr
  if (hr) return hr <= cfg.hrEasyMax ? 'easy' : 'hard'
  // Ohne Puls: Schätzung über Strava Relative Effort pro Stunde
  const re = s.endurance?.relativeEffort
  const min = s.endurance?.movingTimeMin ?? s.durationMin
  if (re && min) return (re / min) * 60 >= RE_PER_HOUR_HARD ? 'hard' : 'easy'
  return undefined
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

/** Session-RPE-Last (Minuten × RPE × Dichte). Ohne RPE wird 5 angenommen. */
export const sessionLoad = (s: Session) => (s.durationMin ?? 0) * (s.rpe ?? 5) * (DENSITY[s.type] ?? 1)

/**
 * Akut-chronisch-Verhältnis (ACWR) der Last: 7-Tage-Summe vs. Wochenschnitt der letzten 28 Tage.
 * ~0.8–1.3 gilt als "Sweet Spot", > 1.5 als erhöhtes Verletzungsrisiko.
 */
export function acwr(sessions: Session[], endIso: string, filter: (s: Session) => boolean) {
  let acute = 0
  let chronic = 0
  const a0 = addDays(endIso, -6)
  const c0 = addDays(endIso, -27)
  for (const s of sessions) {
    if (!isDone(s) || !filter(s) || s.date > endIso) continue
    const l = sessionLoad(s)
    if (s.date >= a0) acute += l
    if (s.date >= c0) chronic += l
  }
  chronic /= 4
  return { acute, chronic, ratio: chronic > 0 ? acute / chronic : null }
}

/** Grad-Sortierung für Fontainebleau (6a..8c+) und V-Skala. */
export function gradeValue(g: string) {
  const v = /^v(\d+)/i.exec(g.trim())
  if (v) return Number(v[1]) * 3 + 10
  const f = /^(\d)([abc])(\+?)/i.exec(g.trim())
  if (f) return Number(f[1]) * 6 + 'abc'.indexOf(f[2].toLowerCase()) * 2 + (f[3] ? 1 : 0)
  return 0
}
