// Geplante Einheit direkt in der passenden Aufzeichnungs-Ansicht starten (Campus, Hangboard, Timer, Kraft-Log).
import { safeSet } from './idb'
import { exDef, matchExercise } from './exercises'
import { isHold, normHold } from './exerciseLog'
import { go } from './router'
import type { AppConfig, Session } from './types'

export type WorkoutKind = 'campus' | 'finger' | 'routine' | 'sets'

export function campusRoutineFor(s: Session, config: AppConfig) {
  const list = config.campusRoutines ?? []
  return list.find((r) => r.id === s.campus?.routineId) ?? list.find((r) => r.name === s.title || r.name === s.campus?.routine)
}

/** Welche Ansicht passt zu dieser Einheit? undefined = nichts zum Starten (z.B. Ausdauer, Bouldern). */
export function workoutKind(s: Session, config: AppConfig): WorkoutKind | undefined {
  if (s.source === 'strava' || s.section === 'endurance') return undefined
  if (s.type === 'campus') return 'campus'
  if (s.finger?.blocks.length) return 'finger'
  const ex = (s.exercises ?? []).filter((e) => e.done !== false || s.status !== 'done')
  if (!ex.length) return undefined
  // Nur Zeitübungen (Mobilität, Dehnen, Rumpf) -> Intervall-Timer, sonst Sätze mit Pausen-Timer
  if (ex.every((e) => e.durationSec && !e.reps && !e.setsDetail?.length)) return 'routine'
  if (ex.some((e) => e.sets || e.reps || e.setsDetail?.length)) return 'sets'
  void config
  return undefined
}

/** Ruheabstand zwischen Sätzen je Kategorie (s). */
const restFor = (s: Session) => (s.type === 'rehab' || s.type === 'physio' || s.type === 'prevention' ? 60 : s.type === 'campus' ? 180 : 120)

export function startWorkout(s: Session, config: AppConfig) {
  const kind = workoutKind(s, config)
  if (kind === 'finger') return go(`${s.finger!.blocks.some((b) => b.mode === 'pull') ? 'train' : 'hangtimer'}/${encodeURIComponent(s.id)}`)
  if (kind === 'routine') return go(`routine/plan?plan=${encodeURIComponent(s.id)}`)
  if (kind === 'campus') {
    if (!localStorage.getItem('ta-live-campus')) {
      const routine = campusRoutineFor(s, config)
      safeSet(
        'ta-live-campus',
        JSON.stringify({ startedAt: Date.now(), routine, item: 0, set: 0, entries: [], draft: { seq: [], style: 'ladder', lead: 'R', reps: 1, ok: true }, planId: s.id }),
      )
    }
    return go('campus')
  }
  if (kind === 'sets') {
    const cur = JSON.parse(localStorage.getItem('ta-live-kraft') ?? 'null') as { items?: { sets: { done: boolean }[] }[] } | null
    const busy = cur?.items?.some((i) => i.sets.some((x) => x.done))
    if (!busy) {
      const items = (s.exercises ?? []).map(normHold).map((e) => {
        const timed = isHold(e) || (!!e.durationSec && !e.reps)
        const d = (e.code && exDef(e.code)) || matchExercise(e.name)
        const sets = e.setsDetail?.length
          ? e.setsDetail.map((x) => ({ ...x, done: false }))
          : Array.from({ length: Math.max(1, e.sets ?? 1) }, () => ({ ...(timed ? { sec: e.durationSec } : { reps: e.reps }), kg: kgOf(e.load), done: false }))
        return { ex: d?.id ?? e.name, name: e.name, note: e.notes, ...(timed ? { timed } : {}), sets }
      })
      safeSet('ta-live-kraft', JSON.stringify({ startedAt: Date.now(), items, restSec: restFor(s), planId: s.id, title: s.title }))
    }
    return go('kraft')
  }
}

const kgOf = (load?: string) => {
  const m = /([+-]?\d+(?:[.,]\d+)?)\s*kg/i.exec(load ?? '')
  return m ? Number(m[1].replace(',', '.')) : undefined
}
