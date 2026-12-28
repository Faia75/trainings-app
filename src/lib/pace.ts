// Tempo beim Klettern aus den Uhrzeiten der Einträge.
import type { Problem } from './types'

export function timeOf(ms: number): string {
  const d = new Date(ms)
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
}
export const secOfDay = (t: string) => t.split(':').reduce((a, x, i) => a + Number(x) * [3600, 60, 1][i], 0)

/** Mittlerer Abstand zwischen den Einträgen und Versuche pro Stunde. Braucht mindestens drei Einträge mit Uhrzeit. */
export function attemptPace(problems: Problem[]): { restMin: number; perHour: number } | undefined {
  const l = problems.filter((p) => p.at).sort((a, b) => secOfDay(a.at!) - secOfDay(b.at!))
  if (l.length < 3) return undefined
  const sec = secOfDay(l[l.length - 1].at!) - secOfDay(l[0].at!)
  if (sec < 60) return undefined
  // Der erste Eintrag liegt vor der gemessenen Zeit, zählt also nicht mit
  const attempts = l.slice(1).reduce((a, p) => a + (p.attempts ?? 1), 0)
  return { restMin: Math.round((sec / (l.length - 1) / 60) * 10) / 10, perHour: Math.round((attempts / sec) * 3600) }
}
