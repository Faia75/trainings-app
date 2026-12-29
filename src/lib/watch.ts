// Abgleich mit der Garmin-Uhr über intervals.icu. Er läuft im Daten-Repo (Workflow «Garmin-Abgleich»),
// die App liest nur das Ergebnis und kann ihn anstossen.
import { clockOf, shortDate, toISO } from './dates'

export const WATCH_FILE = 'intervals-status.json'
export const WATCH_EVENT = 'intervals-sync'

export interface WatchStatus {
  at: string // letzter Abgleich
  ok: boolean
  okAt?: string // letzter ohne Fehler
  planned?: number // Workouts der nächsten zwei Wochen
  changed?: number
  errors?: string[]
}

/** Der Zeitplan läuft mehrmals täglich: nach einem Tag ohne Abgleich stimmt etwas nicht. */
const STALE_MS = 24 * 3600e3
export const isStale = (w: WatchStatus, now = Date.now()) => now - Date.parse(w.at) > STALE_MS

const when = (iso: string, now: number) => {
  const t = Date.parse(iso)
  const day = toISO(new Date(t))
  return `${day === toISO(new Date(now)) ? 'heute' : shortDate(day)} ${clockOf(t)}`
}

/** Zustand in Worten, bad = Fabian sollte hinschauen. */
export function watchText(w: WatchStatus, now = Date.now()): { text: string; bad: boolean } {
  if (!w.ok) return { text: `Fehler beim Abgleich, ${when(w.at, now)}.${w.okAt ? ` Zuletzt geklappt: ${when(w.okAt, now)}.` : ''}`, bad: true }
  if (isStale(w, now)) return { text: `Seit über einem Tag kein Abgleich mehr, zuletzt ${when(w.at, now)}.`, bad: true }
  const n = w.planned ?? 0
  return { text: `Abgeglichen ${when(w.at, now)}. ${n === 1 ? '1 Workout' : `${n} Workouts`} in den nächsten zwei Wochen.`, bad: false }
}
