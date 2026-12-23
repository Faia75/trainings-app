// Geplanter Ablauf einer Ausdauereinheit: Text für die Anzeige und geschätzte Dauer.
// Die Umrechnung in das Format der Uhr macht scripts/intervals-push.mjs im Daten-Repo.
import type { WorkoutStep } from './types'

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
const NAME = { warmup: 'Einfahren/Einlaufen', work: '', cooldown: 'Ausfahren/Auslaufen' } as const

/** "4 × 8 min Z4, 3 min locker" */
export function stepText(s: WorkoutStep): string {
  const reps = s.reps ?? 1
  const size = s.km ? `${num(s.km)} km` : `${num(s.min ?? 0)} min`
  return `${NAME[s.kind] ? `${NAME[s.kind]} ` : ''}${reps > 1 ? `${reps} × ` : ''}${size} Z${s.zone}${reps > 1 && s.restMin ? `, ${num(s.restMin)} min locker` : ''}`
}

/** Dauer in Minuten. Mit Strecken statt Zeiten lässt sie sich nicht angeben. */
export function stepsMin(l: WorkoutStep[]): number | undefined {
  if (!l.length || l.some((s) => !s.min)) return undefined
  return Math.round(l.reduce((a, s) => a + (s.reps ?? 1) * (s.min! + ((s.reps ?? 1) > 1 ? (s.restMin ?? 0) : 0)), 0))
}
