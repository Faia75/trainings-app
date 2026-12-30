// Geplante Einheit direkt in der passenden Aufzeichnungs-Ansicht starten (Campus, Hangboard, Timer, Kraft-Log).
import { safeSet } from './idb'
import { exDef, matchExercise } from './exercises'
import { isHold, isLeg, normHold } from './exerciseLog'
import { loadRange, rhythmOf, shortOf, splitNotes } from './planText'
import { go } from './router'
import { lastTime, type LastTime } from './sets'
import type { AppConfig, Beat, Session } from './types'

export type WorkoutKind = 'campus' | 'finger' | 'routine' | 'sets' | 'climb'

export function campusRoutineFor(s: Session, config: AppConfig) {
  const list = config.campusRoutines ?? []
  return list.find((r) => r.id === s.campus?.routineId) ?? list.find((r) => r.name === s.title || r.name === s.campus?.routine)
}

/** Welche Ansicht passt zu dieser Einheit? undefined = nichts zum Starten (z.B. Ausdauer, Physio-Termin). */
export function workoutKind(s: Session, config: AppConfig): WorkoutKind | undefined {
  if (s.source === 'strava' || s.section === 'endurance') return undefined
  if (s.type === 'campus') return 'campus'
  if (s.finger?.blocks.length) return 'finger'
  if (s.type === 'boulder' || s.type === 'board' || s.type === 'rope') return 'climb'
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

/** Was vor dem Start gewählt wurde. Positionen beziehen sich auf die Übungen der (Kurz-)Fassung. */
export interface StartOptions {
  short?: boolean
  omit?: number[] // heute weglassen
  shallow?: number[] // weniger tief
}
export const SHALLOW = 'Heute weniger tief: nur so weit, wie es schmerzfrei geht.'

/** Einheit so, wie sie heute gemacht wird. */
export function adapted(s: Session, o: StartOptions): Session {
  const base = (o.short && shortOf(s)) || s
  if (!o.omit?.length && !o.shallow?.length) return base
  const { per } = splitNotes(base.notes, base.exercises ?? [])
  return {
    ...base,
    exercises: (base.exercises ?? []).flatMap((e, i) => (o.omit?.includes(i) ? [] : [o.shallow?.includes(i) ? { ...e, notes: [SHALLOW, e.notes ?? per[i]].filter(Boolean).join('\n') } : e])),
  }
}
const list = (l?: number[]) => (l?.length ? l.join('.') : undefined)
/** Auswahl als Adresse, damit sie auch nach dem Neuladen gilt. */
export const startQuery = (o: StartOptions) =>
  Object.entries({ kurz: o.short ? '1' : undefined, ohne: list(o.omit), sanft: list(o.shallow) })
    .flatMap(([k, v]) => (v ? [`&${k}=${v}`] : []))
    .join('')
export const startOptions = (q: URLSearchParams): StartOptions => {
  const nums = (k: string) => q.get(k)?.split('.').map(Number)
  return { short: q.get('kurz') === '1', omit: nums('ohne'), shallow: nums('sanft') }
}

export interface LiveSet {
  kg?: number
  reps?: number
  sec?: number // Halteübung: Sekunden statt Wiederholungen
  done: boolean
  warm?: boolean // Aufwärmsatz: zählt nicht zum Training
}
export interface LiveItem {
  ex: string // Bibliotheks-id oder freier Name
  name?: string // Name aus dem Plan (z.B. "Lateral Step-down links")
  note?: string
  timed?: boolean // Sätze in Sekunden
  target?: string // geplante Last als Text, z.B. "40–50 kg, RPE 6–7"
  group?: string // im Wechsel mit Übungen derselben Gruppe
  rhythm?: Beat[]
  last?: LastTime
  pain?: number
  skipped?: boolean
  noWarm?: boolean // Aufwärmsätze abgelehnt
  rir?: number // Reserve nach dem letzten Satz
  sets: LiveSet[]
}

/** Gewicht zum Start: genaue Vorgabe aus dem Plan, sonst wie letztes Mal (innerhalb der Spanne), sonst der tiefere Wert. */
export function startKg(load: string | undefined, last: LastTime | undefined, k: number): number | undefined {
  const r = loadRange(load)
  if (r && r.lo === r.hi) return r.lo
  const prev = last && last.sets.length ? (last.sets[k] ?? last.sets[last.sets.length - 1]).kg : undefined
  if (!r) return prev
  return prev === undefined ? r.lo : Math.min(r.hi, Math.max(r.lo, prev))
}

/** Gewicht im Namen, z.B. «Medizinballstoss 2 kg». */
const KG_IN_NAME = /\s*[,(]?\s*(\d+(?:[.,]\d+)?)\s*kg\)?/i
export const kgFromName = (name: string): number | undefined => {
  const m = KG_IN_NAME.exec(name)
  return m ? Number(m[1].replace(',', '.')) : undefined
}
/** Kurzer Name für die grosse Anzeige: Das Gewicht steht dort schon im Zahlenfeld. */
export const shortName = (name: string) => name.replace(KG_IN_NAME, '').trim() || name

/** Ab diesem Gewicht lohnen sich Aufwärmsätze. */
const WARM_FROM = 30
const WARM = [[0.4, 8], [0.6, 5], [0.8, 3]] as const
/** Aufwärmsätze zu einem Arbeitsgewicht: 40, 60 und 80 %, auf 2,5 kg gerundet. Unter 50 kg genügen zwei. */
export function warmupSets(kg: number | undefined): LiveSet[] {
  if (!kg || kg < WARM_FROM) return []
  return (kg < 50 ? [WARM[0], WARM[2]] : WARM).map(([p, reps]) => ({ kg: Math.round((kg * p) / 2.5) * 2.5, reps, done: false, warm: true }))
}
/**
 * Aufwärmsätze gehören zur ersten schweren Übung für Oberkörper und Beine, danach ist der Körper bereit.
 * Nicht bei Halteübungen, im Wechsel oder wenn schon ein Satz erledigt ist.
 */
export function suggestWarmup(items: LiveItem[], i: number): LiveSet[] {
  const heavy = (x: LiveItem) => !x.timed && !x.skipped && (x.sets.find((s) => !s.warm)?.kg ?? 0) >= WARM_FROM
  const it = items[i]
  if (!it || !heavy(it) || it.noWarm || it.group || it.sets.some((s) => s.warm || s.done)) return []
  if (items.slice(0, i).some((x) => heavy(x) && isLeg(x.ex) === isLeg(it.ex))) return []
  return warmupSets(it.sets[0].kg)
}

/** Übungen einer Einheit fürs Kraft-Log. */
export function liveItems(s: Session, sessions: Session[]): LiveItem[] {
  const { per } = splitNotes(s.notes, s.exercises ?? [])
  return (s.exercises ?? []).map(normHold).map((e, i) => {
    const timed = isHold(e) || (!!e.durationSec && !e.reps)
    const d = (e.code && exDef(e.code)) || matchExercise(e.name)
    const last = lastTime(sessions, e, s.id)
    const note = [e.notes, e.notes?.startsWith(SHALLOW) ? undefined : per[i]].filter(Boolean).join('\n')
    const rhythm = e.rhythm ?? rhythmOf(note)
    const sets = e.setsDetail?.length
      ? e.setsDetail.map((x) => ({ ...x, done: false }))
      : Array.from({ length: Math.max(1, e.sets ?? 1) }, (_, k) => ({ ...(timed ? { sec: e.durationSec } : { reps: e.reps }), kg: startKg(e.load, last, k) ?? kgFromName(e.name), done: false }))
    return {
      ex: d?.id ?? e.name,
      name: e.name,
      ...(note ? { note } : {}),
      ...(timed ? { timed } : {}),
      ...(e.load ? { target: e.load } : {}),
      ...(e.group ? { group: e.group } : {}),
      ...(rhythm ? { rhythm } : {}),
      ...(last ? { last } : {}),
      sets,
    }
  })
}

export function startWorkout(s: Session, config: AppConfig, sessions: Session[], o: StartOptions = {}) {
  const kind = workoutKind(s, config)
  if (kind === 'finger') return go(`${s.finger!.blocks.some((b) => b.mode === 'pull') ? 'train' : 'hangtimer'}/${encodeURIComponent(s.id)}`)
  if (kind === 'routine') return go(`routine/plan?plan=${encodeURIComponent(s.id)}${startQuery(o)}`)
  if (kind === 'climb') return go(`tracker?type=${s.type}&plan=${encodeURIComponent(s.id)}`)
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
      const today = adapted(s, o)
      safeSet('ta-live-kraft', JSON.stringify({ startedAt: Date.now(), items: liveItems(today, sessions), restSec: restFor(s), planId: s.id, title: s.title, ...(today.shortened ? { short: true } : {}) }))
    }
    return go('kraft')
  }
}
