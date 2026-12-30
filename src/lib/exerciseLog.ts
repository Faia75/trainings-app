// Verlauf und Vorschläge für Knie- und Kraftübungen (Wiederholungen, Gewicht, Schmerz).
import { addDays, shortDate } from './dates'
import { exDef, matchExercise, type ExDef } from './exercises'
import { loadRange } from './planText'
import { typeInfo } from './categories'
import { partLabel } from './injuries'
import type { BodyPart, Exercise, Session } from './types'

type SetEntry = { kg?: number; reps?: number; sec?: number }

export const exKey = (e: Exercise): string => (e.code && exDef(e.code)?.id) || matchExercise(e.name)?.id || e.name.replace(/\s*\(?(links|rechts)\)?$/i, '').trim()
const defOf = (key: string): ExDef | undefined => exDef(key)
export const isHold = (e: Exercise) => !!defOf(exKey(e))?.hold
/** Halteübung mit Sekunden. Bis 26.12.2026 standen die Sekunden im Kraft-Log als Wiederholungen. */
export function normHold(e: Exercise): Exercise {
  if (!isHold(e)) return e
  const { reps, ...rest } = e
  const sec = e.durationSec ?? reps
  return {
    ...rest,
    ...(sec ? { durationSec: sec } : {}),
    ...(e.setsDetail ? { setsDetail: e.setsDetail.map(({ reps: r, ...x }) => ({ ...x, sec: x.sec ?? r })) } : {}),
  }
}
/** Ein Satz als Text: "20 kg × 4", "15 s", "5 kg × 15 s". */
export const setText = (x: SetEntry) => `${x.kg ? `${x.kg} kg × ` : ''}${x.sec !== undefined ? `${x.sec} s` : (x.reps ?? '–')}`

/** Zählbar sind Übungen mit Wiederholungen, keine Dehnungen und Mobilisationen. */
const counts = (e: Exercise) => !!(e.reps || e.setsDetail?.some((x) => x.reps || (x.sec && isHold(e)))) && !['mobility', 'stretch'].includes(defOf(exKey(e))?.cat ?? '') && (e.stravaType ?? defOf(exKey(e))?.strava) !== 'STRETCH'
export const isLeg = (key: string) => ['knee', 'ankle'].includes(defOf(key)?.cat ?? '') || /squat|kniebeuge|kreuzheb|deadlift|bss/i.test(`${key} ${defOf(key)?.name ?? ''}`)

const kgOf = (load?: string) => {
  const r = loadRange(load)
  return r && Math.abs(r.lo)
}
export const setsOf = (raw: Exercise): SetEntry[] => {
  const e = normHold(raw)
  return e.setsDetail?.length ? e.setsDetail : Array.from({ length: e.sets ?? 1 }, () => ({ reps: e.reps, kg: kgOf(e.load), ...(isHold(e) ? { sec: e.durationSec } : {}) }))
}
const amount = (x: SetEntry) => x.sec ?? x.reps
const reps = (l: SetEntry[]) => l.reduce((a, x) => a + (amount(x) ?? 0), 0)
const topKg = (l: SetEntry[]) => Math.max(0, ...l.map((x) => x.kg ?? 0))

/** "3 × 15", "3 × 15 s" bzw. "3 × 5 mit 20 kg", bei ungleichen Sätzen alle Werte. */
export function setsText(l: SetEntry[]): string {
  const r = [...new Set(l.map((x) => amount(x) ?? 0))]
  const kg = topKg(l)
  return `${r.length === 1 ? `${l.length} × ${r[0]}` : l.map((x) => amount(x) ?? '–').join(', ')}${l.some((x) => x.sec !== undefined) ? ' s' : ''}${kg ? ` mit ${kg} kg` : ''}`
}

export interface ExDay {
  date: string
  session: Session
  sets: SetEntry[] // schwächere Seite, wenn links und rechts getrennt erfasst sind
  kg: number
  reps: number // bei Halteübungen Sekunden
  rir?: number // Reserve nach dem letzten Satz
}
export interface ExHistory {
  key: string
  name: string
  days: ExDay[]
  weighted: boolean // Gewicht im Spiel: dann zeigt die Kurve kg, sonst Wiederholungen bzw. Sekunden
  hold: boolean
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
      const h = out.get(key) ?? { key, name: defOf(key)?.name ?? key, days: [], weighted: false, hold: isHold(e) }
      const sets = setsOf(e)
      const day: ExDay = { date: s.date, session: s, sets, kg: topKg(sets), reps: reps(sets), ...(e.rir !== undefined ? { rir: e.rir } : {}) }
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
  leg: boolean // Bein-, Knie- und Reha-Übung: nur nach Rücksprache steigern
  next?: { reps?: number; kg?: number }
}

type Checks = Record<string, Partial<Record<BodyPart, number>>>
const nums = (l: (number | undefined)[]) => l.filter((v): v is number => v !== undefined)

/** Schmerz an diesen Stellen während und nach der Einheit. undefined = nichts angegeben. */
function painOf(s: Session, parts: BodyPart[]): number | undefined {
  const p = s.pain
  const v = nums(parts.flatMap((k) => [...(k === 'knee' ? [p?.knee, p?.knee1h, p?.kneeNext] : k === 'elbow' || k === 'finger' ? [p?.[k]] : []), ...Object.values(p?.parts?.[k] ?? {})]))
  return v.length ? Math.max(...v) : undefined
}

/** Schmerz im Alltag: Tages-Check und Reaktion auf andere Einheiten, von einem Tag bis zum anderen. */
function painBetween(all: Session[], checks: Checks, parts: BodyPart[], from: string, to: string): { v: number; date: string; after?: Session }[] {
  return [
    ...all.filter((s) => s.status === 'done' && s.date >= from && s.date <= to).flatMap((s) => {
      const v = painOf(s, parts)
      return v === undefined ? [] : [{ v, date: s.date, after: s }]
    }),
    ...Object.entries(checks).flatMap(([date, c]) => {
      const v = date >= from && date <= to ? nums(parts.map((k) => c[k])) : []
      return v.length ? [{ v: Math.max(...v), date }] : []
    }),
  ]
}

/** Obergrenze der Wiederholungen, danach kommt Gewicht oder die schwerere Variante. */
const repCap = (r: number, weighted: boolean) => (weighted ? Math.max(r, 12) : r < 12 ? 12 : 20)

/**
 * Vorschlag je Übung aus den letzten zwei Einheiten: erst mehr Wiederholungen, dann mehr Gewicht.
 * Beim Knie und bei Verletzungen (part) zählt alles seit der vorletzten Einheit, auch der Tages-Check und lange Ausdauer:
 * Die Stelle reagiert oft erst dort.
 */
export function exerciseSteps(planned: Session[], all: Session[], checks: Checks = {}, injured?: BodyPart): ExStep[] {
  const plan = new Map<string, Exercise>()
  for (const s of [...planned].sort((a, b) => a.date.localeCompare(b.date))) for (const e of s.type === 'campus' ? [] : (s.exercises ?? [])) if (counts(e) && !isHold(e)) plan.set(exKey(e), e)
  const hist = new Map(exerciseHistory(all).map((h) => [h.key, h]))
  return [...plan].map(([key, e]) => {
    const leg = !!injured || isLeg(key)
    const parts: BodyPart[] = injured ? [injured] : leg ? ['knee'] : ['elbow', 'finger']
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
    const pains = last.map((d) => painOf(d.session, parts))
    const own = Math.max(0, ...nums(pains))
    const life = leg && last.length ? painBetween(all, checks, parts, last[0].date, '9999') : []
    const top = life.reduce<(typeof life)[number] | undefined>((m, x) => (!m || x.v > m.v ? x : m), undefined)
    const worst = Math.max(own, top?.v ?? 0)
    const part = injured ? partLabel(injured) : leg ? 'Knie' : 'Ellbogen und Finger'
    if (own >= 5) return step('down', `${part} zuletzt ${own}/10: ein Drittel weniger`, { reps: Math.max(3, Math.round((r * 2) / 3)) })
    if (worst >= 3) {
      const src = top && top.v > own ? (top.after ? ` nach ${typeInfo(top.after.type).label} am ${shortDate(top.date)}` : ` am ${shortDate(top.date)}`) : ' zuletzt'
      return step('same', `${part} ${worst}/10${src}`)
    }
    const latest = last.at(-1)
    const full = latest && latest.reps >= reps(cur) && latest.kg >= kg
    if (full && latest.rir === 0) return step('same', `am ${shortDate(latest.date)} ging keine Wiederholung mehr, also erst so festigen`)
    // Viel Reserve: gleich mehr Gewicht. Bei Beinen und Verletzungen gilt weiter der vorsichtige Weg über zwei Einheiten.
    if (full && !leg && kg && (latest.rir ?? 0) >= 3 && pains.at(-1) !== undefined) return step('up', `am ${shortDate(latest.date)} wären noch drei oder mehr gegangen`, { kg: kg + 2.5, reps: r })
    if (last.length < 2) return step('same', 'noch keine zwei erfassten Einheiten')
    const missed = last.find((d) => d.reps < reps(cur) || d.kg < kg)
    if (missed) return step('same', `am ${shortDate(missed.date)} nicht alles geschafft`)
    // Dort genügt der Tages-Check am selben Tag oder am Tag danach
    const known = last.every((d, i) => pains[i] !== undefined || (leg && painBetween(all, checks, parts, d.date, addDays(d.date, 1)).length > 0))
    if (!known) return step('same', `${part}: keine Schmerzangabe zu den letzten zwei Einheiten`)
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
