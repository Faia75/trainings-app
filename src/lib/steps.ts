// Geplanter Ablauf einer Ausdauereinheit: Text für die Anzeige und geschätzte Dauer.
// Die Umrechnung in das Format der Uhr macht scripts/intervals-workout.mjs im Daten-Repo.
import { pair, sessionFtp } from './power'
import type { AppConfig, Session, WorkoutStep } from './types'

const num = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')
const NAME = { warmup: 'Einfahren/Einlaufen', work: '', cooldown: 'Ausfahren/Auslaufen' } as const

const span = (a: number, b: number, sep: string) => (a === b ? num(a) : `${num(a)}${sep}${num(b)}`)
function pctText(p: [number, number], ramp: boolean | undefined, ftp: number): string {
  const sep = ramp ? ' → ' : '–'
  return `${ramp ? 'Rampe ' : ''}${span(Math.round((p[0] * ftp) / 100), Math.round((p[1] * ftp) / 100), sep)} W (${span(p[0], p[1], sep)} %)`
}

/**
 * "4 × 8 min Z4, 3 min locker". Mit ride (nur Rad) die Leistung: "3 × 8 min 180–190 W (90–95 %), 85–95 U/min, 4 min 100–110 W (50–55 %)".
 * Prozente brauchen ride.ftp, sonst steht die Pulszone da.
 */
export function stepText(s: WorkoutStep, ride?: { ftp?: number }): string {
  const reps = s.reps ?? 1
  const size = s.km ? `${num(s.km)} km` : `${num(s.min ?? 0)} min`
  const pct = ride?.ftp ? pair(s.pct) : undefined
  const rest = ride?.ftp ? pair(s.restPct) : undefined
  const rpm = ride && pair(s.rpm)
  let target = `Z${s.zone}`
  if (ride && s.watts) target = s.addWatts && reps > 1 ? `${s.watts} → ${s.watts + (reps - 1) * s.addWatts} W (+${s.addWatts} W)` : `${s.watts} W`
  else if (pct) target = pctText(pct, s.ramp, ride!.ftp!)
  return (
    `${NAME[s.kind] ? `${NAME[s.kind]} ` : ''}${reps > 1 ? `${reps} × ` : ''}${size} ${target}${rpm ? `, ${span(rpm[0], rpm[1], '–')} U/min` : ''}` +
    `${reps > 1 && s.restMin ? `, ${num(s.restMin)} min ${rest ? pctText(rest, false, ride!.ftp!) : 'locker'}` : ''}`
  )
}

/** Für stepText: Leistung nur bei Radeinheiten. */
export const rideOf = (s: Session, cfg: AppConfig) => (s.type === 'ride' ? { ftp: sessionFtp(s, cfg) } : undefined)

/** Dauer in Minuten. Mit Strecken statt Zeiten lässt sie sich nicht angeben. */
export function stepsMin(l: WorkoutStep[]): number | undefined {
  if (!l.length || l.some((s) => !s.min)) return undefined
  return Math.round(l.reduce((a, s) => a + (s.reps ?? 1) * (s.min! + ((s.reps ?? 1) > 1 ? (s.restMin ?? 0) : 0)), 0))
}
