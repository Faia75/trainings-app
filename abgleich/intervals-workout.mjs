// Umrechnung zwischen Trainings-App und intervals.icu (ohne Netz, darum einzeln testbar).

import { pair, stepWatts } from './power.mjs'

export const SPORT = { ride: 'Ride', run: 'Run', xcski: 'NordicSki', skitour: 'BackcountrySki', hike: 'Hike' }

const num = (n) => String(Math.round(n * 100) / 100)
/** Minuten mit Bruchteil als "1m30s", Strecken in km. */
function size(s) {
  if (s.km) return `${num(s.km)}km`
  const sec = Math.round((s.min ?? 0) * 60)
  return `${sec >= 60 ? `${Math.floor(sec / 60)}m` : ''}${sec % 60 ? `${sec % 60}s` : ''}`
}
const INTENSITY = { warmup: ' intensity=warmup', cooldown: ' intensity=cooldown', work: '' }

const range = ([a, b], unit) => (a === b ? `${num(a)}${unit}` : `${num(a)}-${num(b)}${unit}`)

/**
 * Ablauf im Textformat von intervals.icu. Beispiel: "- 8m Z4 HR", Wiederholungen als "4x" mit Leerzeile davor und danach.
 * Schritte ohne Dauer und Strecke lässt die Uhr nicht zu: sie fallen weg.
 * Mit power (nur Rad) gehen Leistung und Trittfrequenz mit: "- 8m 90-95% 85-95rpm", "- 10m ramp 50%-75%", "- 1m 100w".
 * Prozente brauchen power.ftp, sonst gilt die Pulszone. Syntax: https://forum.intervals.icu/t/workout-builder-syntax-quick-guide/123701
 */
export function workoutText(steps, power) {
  const parts = []
  const pctOf = (p) => (power?.ftp ? pair(p) : undefined)
  for (const s of steps) {
    if (!size(s)) continue
    const reps = s.reps ?? 1
    const rpm = power && pair(s.rpm)
    const pct = pctOf(s.pct)
    const line = (target) => `- ${size(s)} ${target}${rpm ? ` ${range(rpm, 'rpm')}` : ''}${INTENSITY[s.kind] ?? ''}`
    const restPct = pctOf(s.restPct)
    const rest = reps > 1 && s.restMin ? [`- ${size({ min: s.restMin })} ${restPct ? range(restPct, '%') : 'Z1 HR'} intensity=recovery`] : []
    const watts = power && stepWatts(s)
    if (watts && s.addWatts && reps > 1) {
      // Stufen: jede Wiederholung hat andere Watt, darum einzeln statt als "20x"
      parts.push(watts.flatMap((w) => [line(`${num(w)}w`), ...rest]).join('\n'))
      continue
    }
    const target = watts ? `${num(watts[0])}w` : pct ? (s.ramp ? `ramp ${num(pct[0])}%-${num(pct[1])}%` : range(pct, '%')) : `Z${s.zone} HR`
    parts.push(reps > 1 ? [`${reps}x`, line(target), ...rest].join('\n') : line(target))
  }
  return parts.join('\n\n')
}

/** Termin für den Kalender von intervals.icu, undefined = nichts für die Uhr. ftp = der Wert, der auch in intervals.icu steht. */
export function toEvent(s, ftp) {
  const text = SPORT[s.type] && s.steps?.length ? workoutText(s.steps, s.type === 'ride' ? { ftp } : undefined) : ''
  if (!text) return undefined
  return {
    category: 'WORKOUT',
    type: SPORT[s.type],
    name: s.title,
    start_date_local: `${s.date}T${s.time ?? '00:00'}:00`,
    description: text,
    external_id: `ta-${s.id}`,
  }
}

/** Tageswerte in das Format der App: { sleepMin, restHr, hrv }, undefined = nichts Brauchbares. */
export function toHealth(w) {
  const out = {}
  if (w.sleepSecs > 0) out.sleepMin = Math.round(w.sleepSecs / 60)
  if (w.restingHR > 0) out.restHr = Math.round(w.restingHR)
  if (w.hrv > 0) out.hrv = Math.round(w.hrv)
  return Object.keys(out).length ? out : undefined
}
