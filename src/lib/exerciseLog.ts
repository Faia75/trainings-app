// Verlauf und Vorschläge für Knie- und Kraftübungen (Wiederholungen, Gewicht, Schmerz).
import { shortDate } from './dates'
import { exDef, matchExercise, type ExDef } from './exercises'
import type { Exercise, Session } from './types'

type SetEntry = { kg?: number; reps?: number }

export const exKey = (e: Exercise): string => (e.code && exDef(e.code)?.id) || matchExercise(e.name)?.id || e.name.replace(/\s*\(?(links|rechts)\)?$/i, '').trim()
const defOf = (key: string): ExDef | undefined => exDef(key)
/** Zählbar sind Übungen mit Wiederholungen, keine Dehnungen und Mobilisationen. */
const counts = (e: Exercise) => !!(e.reps || e.setsDetail?.some((x) => x.reps)) && !['mobility', 'stretch'].includes(defOf(exKey(e))?.cat ?? '') && (e.stravaType ?? defOf(exKey(e))?.strava) !== 'STRETCH'
const isLeg = (key: string) => ['knee', 'ankle'].includes(defOf(key)?.cat ?? '') || /squat|kniebeuge|kreuzheb|deadlift|bss/i.test(`${key} ${defOf(key)?.name ?? ''}`)

const kgOf = (load?: string) => {
  const m = /(\d+(?:[.,]\d+)?)\s*kg/i.exec(load ?? '')
  return m ? Number(m[1].replace(',', '.')) : undefined
}
export const setsOf = (e: Exercise): SetEntry[] => (e.setsDetail?.length ? e.setsDetail : Array.from({ length: e.sets ?? 1 }, () => ({ reps: e.reps, kg: kgOf(e.load) })))
const reps = (l: SetEntry[]) => l.reduce((a, x) => a + (x.reps ?? 0), 0)
const topKg = (l: SetEntry[]) => Math.max(0, ...l.map((x) => x.kg ?? 0))

/** "3 × 15" bzw. "3 × 5 mit 20 kg", bei ungleichen Sätzen alle Werte. */
export function setsText(l: SetEntry[]): string {
  const r = [...new Set(l.map((x) => x.reps ?? 0))]
  const kg = topKg(l)
  return `${r.length === 1 ? `${l.length} × ${r[0]}` : l.map((x) => x.reps ?? '–').join(', ')}${kg ? ` mit ${kg} kg` : ''}`
}

export interface ExDay {
  date: string
  session: Session
  sets: SetEntry[] // schwächere Seite, wenn links und rechts getrennt erfasst sind
  kg: number
  reps: number
}
export interface ExHistory {
  key: string
  name: string
  days: ExDay[]
  weighted: boolean // Gewicht im Spiel: dann zeigt die Kurve kg, sonst Wiederholungen
}

/** Erledigte Einheiten je Übung, älteste zuerst. */
export function exerciseHistory(sessions: Session[]): ExHistory[] {
  const out = new Map<string, ExHistory>()
  const done = sessions.filter((s) => s.status === 'done' && s.type !== 'campus' && s.exercises?.length).sort((a, b) => a.date.localeCompare(b.date))
  for (const s of done) {
    // Ganze Einheit von Hand abgehakt: dann gilt der Plan als gemacht
    const ticked = s.exercises!.some((e) => e.done)
    for (const e of s.exercises!) {
      if (!counts(e) || (ticked && !e.done)) continue
      const key = exKey(e)
      const h = out.get(key) ?? { key, name: defOf(key)?.name ?? key, days: [], weighted: false }
      const sets = setsOf(e)
      const day: ExDay = { date: s.date, session: s, sets, kg: topKg(sets), reps: reps(sets) }
      const last = h.days[h.days.length - 1]
      if (last?.session.id !== s.id) h.days.push(day)
      else if (day.kg < last.kg || (day.kg === last.kg && day.reps < last.reps)) h.days[h.days.length - 1] = day
      if (day.kg) h.weighted = true
      out.set(key, h)
    }
  }
  return [...out.values()].sort((a, b) => b.days.length - a.days.length)
}

export interface ExStep {
  key: string
  name: string
  from: string
  to: string
  why: string
  change: 'up' | 'down' | 'same'
  leg: boolean // Bein- und Knieübung: nur nach Rücksprache steigern
  next?: { reps?: number; kg?: number }
}

/** Schmerz einer Einheit an der Stelle, die diese Übung belastet. undefined = nichts angegeben. */
function painOf(s: Session, leg: boolean): { max: number; calm: boolean } | undefined {
  const p = s.pain
  const vals = leg ? [p?.knee, p?.knee1h, p?.kneeNext] : [p?.elbow, p?.finger]
  const given = vals.filter((v): v is number => v !== undefined)
  if (!given.length) return undefined
  // Am nächsten Morgen nicht schlimmer als während der Einheit
  return { max: Math.max(...given), calm: !leg || (p?.kneeNext !== undefined && p.kneeNext <= Math.max(p.knee ?? 0, 1)) }
}

/** Obergrenze der Wiederholungen, danach kommt Gewicht oder die schwerere Variante. */
const repCap = (r: number, weighted: boolean) => (weighted ? Math.max(r, 12) : r < 12 ? 12 : 20)

/** Vorschlag je Übung aus den letzten zwei Einheiten: erst mehr Wiederholungen, dann mehr Gewicht. */
export function exerciseSteps(planned: Session[], all: Session[]): ExStep[] {
  const plan = new Map<string, Exercise>()
  for (const s of [...planned].sort((a, b) => a.date.localeCompare(b.date))) for (const e of s.type === 'campus' ? [] : (s.exercises ?? [])) if (counts(e)) plan.set(exKey(e), e)
  const hist = new Map(exerciseHistory(all).map((h) => [h.key, h]))
  return [...plan].map(([key, e]) => {
    const leg = isLeg(key)
    const cur = setsOf(e)
    const r = Math.max(0, ...cur.map((x) => x.reps ?? 0))
    const kg = topKg(cur)
    const step = (change: ExStep['change'], why: string, next?: ExStep['next']): ExStep => ({
      key,
      name: defOf(key)?.name ?? key,
      from: setsText(cur),
      to: setsText(cur.map(() => ({ reps: next?.reps ?? r, kg: next?.kg ?? (kg || undefined) }))),
      why,
      change,
      leg,
      next,
    })
    const last = (hist.get(key)?.days ?? []).slice(-2)
    const pains = last.map((d) => painOf(d.session, leg))
    const worst = Math.max(0, ...pains.map((p) => p?.max ?? 0))
    const part = leg ? 'Knie' : 'Ellbogen und Finger'
    if (worst >= 5) return step('down', `${part} zuletzt ${worst}/10: ein Drittel weniger`, { reps: Math.max(3, Math.round((r * 2) / 3)) })
    if (worst >= 3) return step('same', `${part} zuletzt ${worst}/10`)
    if (last.length < 2) return step('same', 'noch keine zwei erfassten Einheiten')
    if (last.some((d) => d.reps < reps(cur) || d.kg < kg)) return step('same', `am ${shortDate(last.find((d) => d.reps < reps(cur) || d.kg < kg)!.date)} nicht alles geschafft`)
    if (pains.some((p) => !p)) return step('same', `${part}: keine Schmerzangabe zu den letzten zwei Einheiten`)
    if (pains.some((p) => !p!.calm)) return step('same', 'am nächsten Morgen nicht ruhig oder nicht angegeben')
    const cap = repCap(r, !!kg)
    const why = `letzte zwei Einheiten geschafft, ${part} höchstens ${worst}/10`
    if (r < cap) return step('up', why, { reps: Math.min(cap, r + (r < 12 ? 1 : 2)) })
    return step('up', `${why}. Oder statt Gewicht die schwerere Variante`, { kg: kg + 2.5, reps: Math.max(5, Math.round(cap * 0.7)) })
  })
}

export function applyExStep(e: Exercise, steps: Map<string, ExStep>): Exercise {
  const n = steps.get(exKey(e))?.next
  if (!n || !counts(e)) return e
  const upd = (x: SetEntry): SetEntry => ({ ...x, reps: n.reps ?? x.reps, ...(n.kg ? { kg: n.kg } : {}) })
  return {
    ...e,
    ...(n.reps ? { reps: n.reps } : {}),
    ...(e.setsDetail ? { setsDetail: e.setsDetail.map(upd) } : {}),
    ...(n.kg ? { load: `${n.kg} kg` } : {}),
  }
}
