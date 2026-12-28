// Geplante Einheit als Timer-Routine und zurück: was im Timer wirklich gemacht wurde.
import { MOB_REST_SEC, exDef, isPerSide, matchExercise, totalSets, type RoutineItem, type TimedRoutine } from './exercises'
import { rhythmOf, splitNotes, withoutShort } from './planText'
import type { Exercise, Session } from './types'

/** Seite aus dem Namen, z.B. «Knie zur Wand links». */
export const sideOf = (name: string): 'R' | 'L' | undefined => (/\blinks\)?$/i.test(name) ? 'L' : /\brechts\)?$/i.test(name) ? 'R' : undefined)

/** Geplante Einheit mit Zeitübungen als Timer-Routine. Geplante Sätze gelten je Seite. */
export function routineFromSession(s: Session): TimedRoutine {
  const core = s.type === 'strength' || /rumpf/i.test(s.title)
  const { general, per } = splitNotes(withoutShort(s.notes), s.exercises ?? [])
  return {
    id: `plan-${s.id}`,
    name: s.title,
    kind: core ? 'core' : s.type === 'stretch' ? 'stretch' : 'mobility',
    note: general || undefined,
    restSec: core ? 15 : MOB_REST_SEC,
    items: (s.exercises ?? []).map((e, i) => {
      const note = [e.notes, per[i]].filter(Boolean).join('\n')
      const rhythm = e.rhythm?.length ? e.rhythm : rhythmOf(note)
      const def = (e.code && exDef(e.code)) || matchExercise(e.name)
      return {
        ex: def?.id ?? e.name,
        sec: e.durationSec ?? 45,
        name: e.name,
        perSide: /\b(pro|je) Seite\b/i.test(e.name),
        // Seitstütz rechts/links sind eigene Übungen mit eigener Skizze
        ...(!def || def.perSide ? { side: sideOf(e.name) } : {}),
        sets: Math.max(1, e.sets ?? 1),
        ...(note ? { note } : {}),
        ...(rhythm ? { rhythm } : {}),
      }
    }),
  }
}

/** Gemachte Zeit eines Satzes bzw. einer Seite. */
export interface WorkLog {
  item: number // Position in der Routine
  set: number // Satz der Übung, ab 0
  side?: 'R' | 'L'
  sec: number
}
/** Kürzer gilt als weggetippt, nicht als gemacht. */
const MIN_SEC = 5

/** Eintrag für einen Arbeitsschritt mit so viel Restzeit, undefined = nicht gemacht. */
export function workDone(step: { item?: number; set?: number; side?: 'R' | 'L'; sec: number }, left: number): WorkLog | undefined {
  const sec = Math.round(step.sec - Math.max(0, left))
  if (sec < Math.min(MIN_SEC, step.sec)) return undefined
  return { item: step.item ?? 0, set: step.set ?? 0, ...(step.side ? { side: step.side } : {}), sec }
}

/** Eintrag dazu; nochmals Gemachtes ersetzt den alten Eintrag. */
export const addWork = (log: WorkLog[], w?: WorkLog): WorkLog[] => (w ? [...log.filter((l) => l.item !== w.item || l.set !== w.set || l.side !== w.side), w] : log)

/** Alles nach Plan gemacht (ohne Timer eingetragen). */
export const fullLog = (r: TimedRoutine, items = r.items.length): WorkLog[] =>
  r.items.slice(0, items).flatMap((x, item) =>
    Array.from({ length: totalSets(x) }, (_, k): WorkLog => ({ item, set: isPerSide(x) ? k >> 1 : k, sec: x.sec, ...(isPerSide(x) ? { side: k % 2 ? 'L' : 'R' } : x.side ? { side: x.side } : {}) })),
  )

export const doneCount = (log: WorkLog[]) => new Set(log.map((l) => l.item)).size

export const itemName = (x: RoutineItem) => x.name ?? exDef(x.ex)?.name ?? x.ex

/** Übung mit den gemachten Sätzen und Sekunden. Ungleiche Sätze: Durchschnitt, einzeln in der Notiz. */
export function loggedExercise(x: RoutineItem, item: number, log: WorkLog[]): Exercise {
  const d = exDef(x.ex)
  const base = { name: itemName(x), ...(d ? { code: x.ex, stravaType: d.strava } : {}) }
  const own = log.filter((l) => l.item === item)
  if (!own.length) return { ...base, durationSec: x.sec, sets: totalSets(x), done: false }
  const per = isPerSide(x)
  const uneven = own.some((l) => l.sec !== own[0].sec) || (per && own.filter((l) => l.side === 'R').length * 2 !== own.length)
  return {
    ...base,
    durationSec: Math.round(own.reduce((a, l) => a + l.sec, 0) / own.length),
    sets: own.length,
    done: true,
    ...(uneven ? { notes: own.map((l) => `${per ? (l.side === 'R' ? 'rechts ' : 'links ') : ''}${l.sec} s`).join(', ') } : {}),
  }
}
