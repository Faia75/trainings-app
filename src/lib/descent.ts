// Abstieg und Abfahrt: Das Knie leidet meist bergab. Höhenmeter hinunter neben den Schmerz stellen.
import { painAfter, reactionOf, type Checks } from './injuries'
import type { BodyPart, Pain, Reaction, Session, SessionType } from './types'

const MOUNTAIN: SessionType[] = ['hike', 'skitour', 'run', 'piste', 'xcski']
const RIDES: SessionType[] = ['skitour', 'piste', 'xcski']
/** Ab so vielen Metern hinunter lohnt sich die Frage nach dem Beginn. */
const MIN_DOWN = 200
export const downWord = (t: SessionType) => (RIDES.includes(t) ? 'Abfahrt' : 'Abstieg')
export const downOf = (s: Session): number | undefined => (MOUNTAIN.includes(s.type) ? s.endurance?.downM : undefined)
export const metres = (n: number) => `${Math.round(n).toLocaleString('de-CH')} m`
export const metresText = (s: Session) => {
  const d = downOf(s)
  return d ? `${metres(d)} ${downWord(s.type)}` : ''
}

/** Nachfragen, wann es begann: nur bei Schmerz im Bein und wenn es wirklich hinauf und hinunter ging. */
export const asksStart = (s: Session, part: BodyPart, draft: Reaction) => {
  const old = reactionOf(s.pain, part)
  const pain = Math.max(0, ...[draft.during, draft.h1, draft.next, old.during, old.h1, old.next].map((v) => v ?? 0))
  return ['knee', 'hip', 'ankle'].includes(part) && MOUNTAIN.includes(s.type) && pain > 0 && !s.pain?.start && ((downOf(s) ?? 0) >= MIN_DOWN || s.type === 'hike' || s.type === 'skitour')
}
export const startOptions = (t: SessionType): [NonNullable<Pain['start']>, string][] => [['up', 'im Aufstieg'], ['down', RIDES.includes(t) ? 'in der Abfahrt' : 'im Abstieg'], ['after', 'erst danach']]

/** So viele Touren braucht es, bevor die App ein Muster nennt. */
export const MIN_TOURS = 5
export interface DownPattern {
  n: number // Touren mit Höhenmetern und Schmerzangabe
  rows: { s: Session; down: number; pain: number }[] // neueste zuerst
  calm?: number // meiste Meter hinunter ohne Reaktion
  react?: number // wenigste Meter hinunter mit Reaktion
  starts: Record<NonNullable<Pain['start']>, number>
}
export function downPattern(sessions: Session[], checks: Checks, part: BodyPart, limit: number, from: string): DownPattern {
  const rows = sessions
    .filter((s) => s.status === 'done' && s.date >= from && (downOf(s) ?? 0) >= MIN_DOWN)
    .flatMap((s) => {
      const pain = painAfter(s, part, checks)
      return pain === undefined ? [] : [{ s, down: downOf(s)!, pain }]
    })
    .sort((a, b) => b.s.date.localeCompare(a.s.date))
  const starts = { up: 0, down: 0, after: 0 }
  for (const r of rows) if (r.s.pain?.start) starts[r.s.pain.start]++
  const calm = rows.filter((r) => r.pain < limit).map((r) => r.down)
  const react = rows.filter((r) => r.pain >= limit).map((r) => r.down)
  return { n: rows.length, rows, starts, ...(calm.length ? { calm: Math.max(...calm) } : {}), ...(react.length ? { react: Math.min(...react) } : {}) }
}
