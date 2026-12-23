// Fortschritt beim Bouldern und Klettern: je Farbe bzw. Grad, über die Zeit und nach Steilheit oder Stil.
import { gymOf, resultOf, STEEPNESS } from './climbing'
import { gradeValue } from './stats'
import type { AppConfig, Problem, Session } from './types'

export type Entry = { p: Problem; date: string }
export const entriesOf = (list: Session[]): Entry[] => list.filter((s) => s.status === 'done').flatMap((s) => (s.problems ?? []).map((p) => ({ p, date: s.date })))

export interface LevelRow {
  key: string
  label: string
  gym?: string // id der Halle, nur bei Farben
  color?: string
  n: number
  sent: number
  flash: number
  tries?: number // Versuche bis zum Top im Schnitt, nur Geschaffte
}

const levelKey = (p: Problem, cfg: AppConfig) => (p.color ? `${gymOf(cfg, p.gym).id}|${p.color}` : p.grade ? `g|${p.grade}` : undefined)

/** Je Farbe und Halle bzw. je Grad, schwer zuerst. */
export function levelRows(list: Entry[], cfg: AppConfig): LevelRow[] {
  const by = new Map<string, Problem[]>()
  for (const { p } of list) {
    const k = levelKey(p, cfg)
    if (k) by.set(k, [...(by.get(k) ?? []), p])
  }
  const rank = (r: LevelRow) => (r.color ? gymOf(cfg, r.gym).colors.indexOf(r.color) : gradeValue(r.label))
  return [...by]
    .map(([key, ps]): LevelRow => {
      const sent = ps.filter((p) => p.sent)
      const first = ps[0]
      return {
        key,
        label: first.color ?? first.grade,
        ...(first.color ? { color: first.color, gym: gymOf(cfg, first.gym).id } : {}),
        n: ps.length,
        sent: sent.length,
        flash: ps.filter((p) => ['flash', 'onsight'].includes(resultOf(p))).length,
        tries: sent.length ? sent.reduce((a, p) => a + (p.attempts ?? 1), 0) / sent.length : undefined,
      }
    })
    .sort((a, b) => (a.gym ?? '~').localeCompare(b.gym ?? '~') || rank(b) - rank(a))
}

/** Vergleich zweier Zeiträume: Veränderung der Quote bei den Farben und Graden, die in beiden vorkommen. */
export function trend(now: Entry[], before: Entry[], cfg: AppConfig): { sent: number; n: number } | undefined {
  const old = new Map(levelRows(before, cfg).map((r) => [r.key, r]))
  let w = 0
  let d = 0
  for (const r of levelRows(now, cfg)) {
    const o = old.get(r.key)
    if (!o || r.n < 3 || o.n < 3) continue
    const k = Math.min(r.n, o.n)
    d += k * (r.sent / r.n - o.sent / o.n)
    w += k
  }
  return w >= 5 ? { sent: Math.round((d / w) * 100), n: w } : undefined
}

export interface StyleRow {
  label: string
  n: number
  sent: number // Quote 0–100
  diff: number // Prozentpunkte über oder unter deiner Quote bei gleich schweren Bouldern
}
/** Ab so vielen Bouldern sagt eine Quote etwas aus. */
export const MIN_STYLE = 8

/**
 * Stärken und Schwächen: Quote je Steilheit bzw. Stil, verglichen mit der eigenen Quote bei gleicher Farbe oder gleichem Grad.
 * Ohne diesen Vergleich sähe jede Steilheit gut aus, in der du nur leichte Boulder kletterst.
 */
export function styleRows(list: Entry[], cfg: AppConfig, by: 'steepness' | 'tags'): StyleRow[] {
  const rate = new Map(levelRows(list, cfg).map((r) => [r.key, r.sent / r.n]))
  const groups = new Map<string, Problem[]>()
  for (const { p } of list) {
    if (!levelKey(p, cfg)) continue
    for (const k of by === 'tags' ? (p.tags ?? []) : p.steepness ? [p.steepness] : []) groups.set(k, [...(groups.get(k) ?? []), p])
  }
  return [...groups]
    .map(([k, ps]) => {
      const sent = ps.filter((p) => p.sent).length / ps.length
      const expected = ps.reduce((a, p) => a + rate.get(levelKey(p, cfg)!)!, 0) / ps.length
      return { label: STEEPNESS.find((s) => s.key === k)?.label ?? k, n: ps.length, sent: Math.round(sent * 100), diff: Math.round((sent - expected) * 100) }
    })
    .sort((a, b) => b.diff - a.diff)
}
