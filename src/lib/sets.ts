// Krafttraining Satz für Satz: Reihenfolge, Übungen im Wechsel, letztes Mal, Schmerz pro Übung, letzte Notiz.
import { exKey, setsOf } from './exerciseLog'
import { sideOf } from './routine'
import type { Exercise, Session } from './types'

export interface OrderItem {
  name: string
  group?: string
  skipped?: boolean
  sets: { done: boolean }[]
}

const base = (n: string) => n.replace(/[\s,(]*(links|rechts)\)?$/i, '').trim().toLowerCase()

/** Übungen im Wechsel als Listen von Positionen. Gleiche Gruppe im Plan, oder «… links» direkt neben «… rechts». */
export function groupsOf(items: OrderItem[]): number[][] {
  const out: number[][] = []
  const byName = new Map<string, number[]>()
  items.forEach((x, i) => {
    if (x.group) {
      const g = byName.get(x.group)
      if (g) return void g.push(i)
      const n = [i]
      byName.set(x.group, n)
      return void out.push(n)
    }
    const prev = items[i - 1]
    const side = sideOf(x.name)
    const last = out[out.length - 1]
    if (prev && !prev.group && side && sideOf(prev.name) && sideOf(prev.name) !== side && base(prev.name) === base(x.name) && last.length === 1) last.push(i)
    else out.push([i])
  })
  return out
}

export interface SetPos {
  i: number // Übung
  k: number // Satz
}
/** Nächster offener Satz: in einer Gruppe reihum, sonst Übung für Übung. */
export function nextSet(items: OrderItem[]): SetPos | undefined {
  for (const g of groupsOf(items)) {
    const max = Math.max(...g.map((i) => items[i].sets.length))
    for (let k = 0; k < max; k++) for (const i of g) if (!items[i].skipped && items[i].sets[k] && !items[i].sets[k].done) return { i, k }
  }
  return undefined
}

/** Kommt nach diesem Satz eine Pause? Nicht innerhalb einer Runde im Wechsel und nicht nach dem letzten Satz. */
export function restAfter(items: OrderItem[], pos: SetPos): boolean {
  const n = nextSet(items)
  if (!n) return false
  const same = groupsOf(items).some((g) => g.includes(pos.i) && g.includes(n.i))
  return !(same && n.i !== pos.i && n.k === pos.k)
}

const byDate = (a: Session, b: Session) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? ''))

export interface LastTime {
  date: string
  sets: { kg?: number; reps?: number; sec?: number }[]
  pain?: number
  rir?: number
}
/** Dieselbe Übung (und Seite) im letzten erledigten Training. */
export function lastTime(sessions: Session[], e: Exercise, exceptId?: string): LastTime | undefined {
  const key = exKey(e)
  const side = sideOf(e.name)
  for (const s of sessions.filter((x) => x.status === 'done' && x.id !== exceptId && x.exercises?.length).sort(byDate)) {
    const hit = s.exercises!.find((x) => (x.done || x.pain !== undefined) && exKey(x) === key && (!side || !sideOf(x.name) || sideOf(x.name) === side))
    if (hit) return { date: s.date, sets: hit.done ? setsOf(hit) : [], pain: hit.pain, ...(hit.rir !== undefined ? { rir: hit.rir } : {}) }
  }
  return undefined
}

export interface PainfulExercise {
  index: number
  name: string
  pain: number
  date: string
}
/** Übungen der Einheit, die beim letzten Mal ab der Grenze geschmerzt haben. */
export const painfulExercises = (s: Session, sessions: Session[], limit: number): PainfulExercise[] =>
  (s.exercises ?? []).flatMap((e, index) => {
    const l = lastTime(sessions, e, s.id)
    return l?.pain !== undefined && l.pain >= limit ? [{ index, name: e.name, pain: l.pain, date: l.date }] : []
  })

/** Letzte eigene Notiz zu einem Training derselben Art: gleicher Titel, sonst gleiche Kategorie mit gleichen Übungen. */
export function lastComment(sessions: Session[], s: Pick<Session, 'id' | 'type' | 'title' | 'exercises'>): { text: string; date: string } | undefined {
  const keys = new Set((s.exercises ?? []).map(exKey))
  const similar = (x: Session) => {
    if (x.title === s.title) return true
    const own = (x.exercises ?? []).map(exKey)
    if (!keys.size && !own.length) return true
    return own.length > 0 && own.filter((k) => keys.has(k)).length * 2 >= Math.max(own.length, keys.size)
  }
  const hit = sessions.filter((x) => x.status === 'done' && x.id !== s.id && x.type === s.type && x.comment && similar(x)).sort(byDate)[0]
  return hit && { text: hit.comment!, date: hit.date }
}
