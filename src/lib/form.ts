// Trainingsstand über die Zeit: Fitness (42 Tage), Ermüdung (7 Tage), Form, und die Last pro Woche mit Plan.
import { addDays, today, weekStart } from './dates'
import { matchItems } from './plan'
import { isDone, sessionLoad } from './stats'
import type { AppConfig, Session } from './types'

/** Punkte statt Minuten × Anstrengung: 100 Punkte entsprechen ungefähr einer Stunde an der Schwelle. */
const PER_POINT = 4.5
export const points = (s: Session, cfg: AppConfig) => sessionLoad(s, cfg) / PER_POINT

/** Noch offene geplante Einheiten ab heute (heute schon Erledigtes zählt nicht doppelt). */
export function openPlanned(sessions: Session[], t = today()): Session[] {
  const later = sessions.filter((s) => s.status === 'planned' && s.date > t)
  const now = matchItems(sessions.filter((s) => s.date === t)).filter((i) => i.state === 'planned' && i.s.status === 'planned')
  return [...now.map((i) => i.s), ...later]
}

export interface FormDay {
  date: string
  fitness: number
  fatigue: number
  form: number // Fitness minus Ermüdung vom Vorabend
  planned: boolean // Vorschau aus dem Plan
}

/** Tageswerte von from bis t + ahead. Gerechnet wird ab der ersten Einheit in sessions. */
export function formCurve(sessions: Session[], cfg: AppConfig, from: string, t: string, ahead: number): FormDay[] {
  const load = new Map<string, number>()
  const add = (s: Session) => load.set(s.date, (load.get(s.date) ?? 0) + points(s, cfg))
  const done = sessions.filter((s) => isDone(s) && s.date <= t)
  done.forEach(add)
  openPlanned(sessions, t).forEach(add)
  if (!done.length) return []
  const out: FormDay[] = []
  let fit = 0
  let fat = 0
  const end = addDays(t, ahead)
  for (let d = done.reduce((a, s) => (s.date < a ? s.date : a), t); d <= end; d = addDays(d, 1)) {
    const form = fit - fat
    const l = load.get(d) ?? 0
    fit += (l - fit) / 42
    fat += (l - fat) / 7
    if (d >= from) out.push({ date: d, fitness: fit, fatigue: fat, form, planned: d > t })
  }
  return out
}

export type FormState = 'fresh' | 'even' | 'load' | 'deep'
/** Einordnung der Form im Verhältnis zur Fitness (grobe Richtwerte). */
export function formState(d: Pick<FormDay, 'fitness' | 'form'>): FormState {
  const r = d.fitness > 0 ? d.form / d.fitness : 0
  return r > 0.1 ? 'fresh' : r > -0.1 ? 'even' : r > -0.35 ? 'load' : 'deep'
}

/** Unter dieser Fitness sagt das Verhältnis zur Ermüdung wenig: schon zwei Einheiten kippen es. */
export const MIN_FITNESS = 20
export type FormLabel = FormState | 'restart' | 'low' | 'back'

/**
 * Einordnung mit Verlauf. rows sind Tageswerte bis mindestens 84 Tage vor i.
 * restart: tief und deutlich tiefer als vor 12 Wochen; low: tief, aber stabil; back: mehr Reiz als zuletzt, Fitness aber noch gefallen.
 */
export function formLabel(rows: FormDay[], i: number): { label: FormLabel; d28?: number; d84?: number } {
  const r = rows[i]
  const d28 = rows[i - 28] && r.fitness - rows[i - 28].fitness
  const d84 = rows[i - 84] && r.fitness - rows[i - 84].fitness
  const state = formState(r)
  const label: FormLabel =
    r.fitness < MIN_FITNESS ? (d84 !== undefined && d84 < -0.25 * (r.fitness - d84) ? 'restart' : 'low') : state === 'load' && d28 !== undefined && d28 < -2 ? 'back' : state
  return { label, d28, d84 }
}

/** Letzter Tag, bis zu dem eine Vorschau Sinn ergibt: Ab einer freien Woche ist die Last unbekannt. */
export function forecastDays(t: string, ahead: number, freeWeeks: string[] = []): number {
  for (let i = 0; i <= ahead; i++) if (freeWeeks.includes(weekStart(addDays(t, i)))) return Math.max(0, i - 1)
  return ahead
}

export interface WeekLoad {
  week: string
  done: number
  planned: number
  usual: number // Schnitt der 4 Wochen davor, für kommende Wochen der letzten 4 abgeschlossenen
}

/** Last pro Woche: letzte back Wochen, laufende Woche und ahead kommende Wochen mit dem Geplanten. */
export function weekLoads(sessions: Session[], cfg: AppConfig, t: string, back: number, ahead: number): WeekLoad[] {
  const cur = weekStart(t)
  const sum = new Map<string, { done: number; planned: number }>()
  const add = (s: Session, k: 'done' | 'planned') => {
    const w = weekStart(s.date)
    const r = sum.get(w) ?? { done: 0, planned: 0 }
    r[k] += points(s, cfg)
    sum.set(w, r)
  }
  sessions.filter((s) => isDone(s) && s.date <= t).forEach((s) => add(s, 'done'))
  openPlanned(sessions, t).forEach((s) => add(s, 'planned'))
  return Array.from({ length: back + 1 + ahead }, (_, i) => {
    const week = addDays(cur, 7 * (i - back))
    const ref = week > cur ? cur : week
    const usual = [1, 2, 3, 4].reduce((a, n) => a + (sum.get(addDays(ref, -7 * n))?.done ?? 0), 0) / 4
    return { week, ...(sum.get(week) ?? { done: 0, planned: 0 }), usual }
  })
}
