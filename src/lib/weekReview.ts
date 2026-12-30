// Wochenrückblick am Sonntagabend: gemacht gegen geplant, Schmerztrend, bester Moment.
import { typeInfo } from './categories'
import { addDays, fmtDuration, weekStart } from './dates'
import { isHabit } from './habits'
import { mean } from './health'
import { matchItems } from './plan'
import type { DayCheck } from './readiness'
import type { AppConfig, Problem, Session } from './types'
import { entriesOf } from './climbStats'
import { colorRank, gymOf, problemLabel } from './climbing'
import { gradeValue } from './stats'

export interface WeekReview {
  next: 'lighter' | 'same' | 'more' // Entscheid für die kommende Woche
  best?: string // bester Moment
  done: number // erledigte geplante Einheiten
  planned: number
  extra: number // Ungeplantes
}
export const NEXT_LABEL: Record<WeekReview['next'], string> = { lighter: 'Leichter', same: 'Gleich', more: 'Etwas mehr' }

/** Welcher Sonntag gerade dran ist: ab Sonntag 17 Uhr und noch den ganzen Montag. */
export function reviewDay(day: string, hour: number): string | undefined {
  const sunday = addDays(weekStart(day), 6)
  if (day === sunday) return hour >= 17 ? sunday : undefined
  return day === weekStart(day) ? addDays(day, -1) : undefined
}

export function weekFacts(sunday: string, sessions: Session[], checks: Record<string, DayCheck>, cfg: AppConfig) {
  const from = addDays(sunday, -6)
  const items = matchItems(sessions.filter((s) => s.date >= from && s.date <= sunday && !isHabit(s)))
  const planned = items.filter((i) => i.state !== 'extra')
  const doneItems = planned.filter((i) => i.done)
  const done = items.flatMap((i) => (i.done ? [i.done] : []))
  const min = done.reduce((a, s) => a + (s.durationMin ?? 0), 0)
  /** Schnitt dieser Woche gegen die Woche davor. */
  const trend = (k: 'knee' | 'finger') => {
    const avg = (a: string, b: string) => mean(Object.entries(checks).flatMap(([d, c]) => (d >= a && d <= b && c[k] !== undefined ? [{ value: c[k]! }] : [])))
    const now = avg(from, sunday)
    const before = avg(addDays(from, -7), addDays(from, -1))
    if (now === undefined) return undefined
    const n = now.toFixed(1).replace('.', ',').replace(',0', '')
    if (before === undefined) return `Ø ${n}/10, noch kein Vergleich`
    const d = now - before
    return `Ø ${n}/10, ${Math.abs(d) < 0.5 ? 'wie letzte Woche' : d < 0 ? 'besser als letzte Woche' : 'schlechter als letzte Woche'}`
  }
  return { planned: planned.length, done: doneItems.length, extra: items.filter((i) => i.state === 'extra').length, min, knee: trend('knee'), finger: trend('finger'), best: bestMoment(done, cfg) }
}

/** Vorschlag für den besten Moment: schwerster geschaffter Boulder, sonst die längste Tour, sonst die sauberste Einheit. */
function bestMoment(done: Session[], cfg: AppConfig): string | undefined {
  // Grad und Hallenfarbe lassen sich nicht vergleichen: zuerst zählt der Grad, ohne Grad die Farbe
  const rank = (p: Problem) => gradeValue(p.grade ?? '') + Math.max(0, colorRank(p.color, gymOf(cfg, p.gym)))
  const top = entriesOf(done).filter((e) => e.p.sent).sort((a, b) => rank(b.p) - rank(a.p))[0]
  if (top) return `${problemLabel(top.p)} geschafft`
  const tour = done.filter((s) => s.section === 'endurance').sort((a, b) => (b.durationMin ?? 0) - (a.durationMin ?? 0))[0]
  if (tour?.durationMin) return `${typeInfo(tour.type).label} ${fmtDuration(tour.durationMin)}`
  return done.filter((s) => s.quality).sort((a, b) => b.quality! - a.quality!)[0]?.title
}
