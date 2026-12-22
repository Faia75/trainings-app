// Erholungsprüfung für die Planung: nur Hinweise, nichts wird verschoben.
import { addDays, shortDate } from './dates'
import { isWarmup } from './fingerSteps'
import { isInterval } from './categories'
import { enduranceIntensity } from './stats'
import { isBlackrollOnly } from './strava'
import type { AppConfig, Session } from './types'

export const isTest = (s: Session) => !!s.finger?.blocks.some((b) => b.test)

/** Belastender Reiz für die Finger: braucht danach rund 48 Stunden. */
export function hardFinger(s: Session): boolean {
  if (s.type === 'campus' || s.type === 'board') return s.intensity !== 'easy'
  if (s.type === 'boulder') return (s.rpe ?? 0) >= 8 || s.intensity === 'hard'
  if (s.type !== 'finger') return false
  if (s.intensity) return s.intensity !== 'easy'
  const work = (s.finger?.blocks ?? []).filter((b) => !isWarmup(b))
  return !work.length || work.some((b) => b.test || b.pctOf === 'cf' || !b.pct || b.pct > 50)
}

/** Knie-Kraft und andere Bein-Reha (ohne Blackroll). */
export const isLegStrength = (s: Session) => s.type === 'rehab' && !isBlackrollOnly(s)

/** Harte Belastung für die Beine: Intervalle, harte Einheiten, lange Läufe und Bergtage. */
export function hardLegs(s: Session, cfg: AppConfig): boolean {
  if (s.section !== 'endurance') return false
  if (isInterval(s) || enduranceIntensity(s, cfg) === 'hard') return true
  const min = s.durationMin ?? 0
  return (s.type === 'run' && min >= 90) || ((s.type === 'hike' || s.type === 'skitour') && min >= 180)
}

/** Hinweise je geplanter Einheit (id -> Texte). Berücksichtigt auch schon Erledigtes. */
export function planWarnings(all: Session[], cfg: AppConfig): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const add = (s: Session, t: string) => out.set(s.id, [...(out.get(s.id) ?? []), t])
  const byDay = new Map<string, Session[]>()
  for (const s of all) if (s.status !== 'skipped') byDay.set(s.date, [...(byDay.get(s.date) ?? []), s])
  const on = (d: string, f: (s: Session) => boolean) => (byDay.get(d) ?? []).find(f)
  for (const s of all) {
    if (s.status !== 'planned') continue
    const y = addDays(s.date, -1)
    if (isTest(s)) {
      const p = on(y, hardFinger) ?? on(addDays(s.date, -2), hardFinger)
      if (p) add(s, `Vor einem Test besser 2 leichte Tage: ${p.title} am ${shortDate(p.date)}`)
    } else if (hardFinger(s)) {
      const p = on(y, hardFinger) ?? on(s.date, (x) => x.id < s.id && hardFinger(x))
      if (p) add(s, `Weniger als 48 h nach ${p.title}: Finger brauchen meist 2 Tage`)
    }
    if (isLegStrength(s)) {
      const p = on(s.date, (x) => hardLegs(x, cfg)) ?? on(y, (x) => hardLegs(x, cfg))
      if (p) add(s, `Harte Beinbelastung ${p.date === s.date ? 'am selben Tag' : 'am Vortag'} (${p.title}): Knie-Kraft besser davor oder mit Abstand`)
    }
  }
  return out
}
