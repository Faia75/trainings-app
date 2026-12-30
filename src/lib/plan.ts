// Geplantes mit Erledigtem abgleichen (Planung und Seite "Heute").
import { groupOf } from './categories'
import { today } from './dates'
import type { Session } from './types'

/** Tag, an dem eine verschobene Einheit ursprünglich stand. Ältere Einheiten tragen ihn nur in der id (fab-plan-2026-12-30-…). */
export const originalDay = (s: Pick<Session, 'id' | 'movedFrom'>): string | undefined => s.movedFrom ?? /\d{4}-\d{2}-\d{2}/.exec(s.id)?.[0]

export interface Item {
  s: Session // geplante Einheit, oder ungeplant erledigte
  done?: Session // passende erledigte Einheit
  state: 'done' | 'planned' | 'missed' | 'extra'
}

// Physio und Knie-Reha nur mit genau derselben Art abgleichen (z.B. Physio-Termin hakt nicht die Blackroll ab)
const STRICT = new Set<string>(['physio', 'rehab'])

/** Geplante Einheiten mit Erledigtem abgleichen: gleicher Tag + gleiche Art, sonst gleiche Gruppe. */
export function matchItems(list: Session[], blockId?: string): Item[] {
  const t = today()
  // Ohne Block (Seite "Heute"): jede Einheit aus einem Plan zählt als geplant
  const inPlan = (s: Session) => (blockId ? s.planId === blockId : !!s.planId)
  const plan = list.filter((s) => inPlan(s) || (s.status !== 'done' && !s.planId))
  const done = list.filter((s) => s.status === 'done' && !inPlan(s))
  const used = new Set<string>()
  const items: Item[] = plan.map((p) => {
    if (p.status === 'done') return { s: p, done: p, state: 'done' }
    const d =
      done.find((x) => !used.has(x.id) && x.date === p.date && x.type === p.type) ??
      (STRICT.has(p.type) ? undefined : done.find((x) => !used.has(x.id) && x.date === p.date && !STRICT.has(x.type) && groupOf(x) === groupOf(p)))
    if (d) {
      used.add(d.id)
      return { s: p, done: d, state: 'done' }
    }
    return { s: p, state: p.status === 'skipped' || p.date < t ? 'missed' : 'planned' }
  })
  for (const d of done) if (!used.has(d.id)) items.push({ s: d, done: d, state: 'extra' })
  return items.sort((a, b) => (a.s.date + (a.s.time ?? '')).localeCompare(b.s.date + (b.s.time ?? '')))
}
