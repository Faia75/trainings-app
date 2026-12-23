// Tägliche Kleinigkeiten wie die Blackroll: ein Haken statt einer Einheit, damit sie Kalender und Zähler nicht füllen.
import { addDays } from './dates'
import { isBlackrollOnly } from './strava'
import type { Session } from './types'

export const isHabit = (s: Session) => s.habit ?? isBlackrollOnly(s)

export interface HabitRow {
  title: string
  days: { date: string; state: 'done' | 'missed' | 'open' | 'none' }[]
  done: number
  total: number // Tage mit Eintrag, bis heute gezählt
}

/** Pro Gewohnheit, an wie vielen Tagen sie im Zeitraum gemacht wurde. Künftige Tage zählen noch nicht mit. */
export function habitRows(sessions: Session[], from: string, to: string, t: string): HabitRow[] {
  const by = new Map<string, Session[]>()
  for (const s of sessions) if (isHabit(s) && s.date >= from && s.date <= to) by.set(s.title, [...(by.get(s.title) ?? []), s])
  return [...by].map(([title, list]) => {
    const days: HabitRow['days'] = []
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const own = list.filter((s) => s.date === d)
      days.push({ date: d, state: own.some((s) => s.status === 'done') ? 'done' : !own.length ? 'none' : d < t ? 'missed' : 'open' })
    }
    return { title, days, done: days.filter((d) => d.state === 'done').length, total: days.filter((d) => d.date <= t && d.state !== 'none').length }
  })
}
