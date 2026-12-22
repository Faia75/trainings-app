// Warteschlange: jede Änderung liegt zuerst hier und wird erst nach bestätigtem Hochladen entfernt.
import type { FingerResult, Session } from './types'

/** Änderung an einer Monatsdatei (sessions/YYYY-MM.json). */
export interface MonthOp {
  month: string
  upserts: Session[]
  deletes: string[]
  message: string
}
/** Einträge in einer anderen JSON-Datei setzen (Kraftkurven, Tages-Check). */
export interface FileOp {
  file: string
  set: Record<string, unknown>
  message: string
}
export type Op = MonthOp | FileOp
export const isFileOp = (o: Op): o is FileOp => 'file' in o
export const opPath = (o: Op) => (isFileOp(o) ? o.file : `sessions/${o.month}.json`)

export const sortSessions = (l: Session[]) => l.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))

/** Idempotent: kann beliebig oft auf dieselbe Liste angewendet werden. */
export const applyOp = (list: Session[], op: MonthOp) => {
  const drop = new Set([...op.deletes, ...op.upserts.map((x) => x.id)])
  return sortSessions([...list.filter((x) => !drop.has(x.id)), ...op.upserts])
}

/** Commit-Nachricht für mehrere gesammelte Änderungen. */
export const opsMessage = (ops: Op[]) =>
  ops.length === 1 ? ops[0].message : `Gesammelt: ${[...new Set(ops.map((o) => o.message))].join(' · ')}`.slice(0, 200)

export const curveFile = (id: string) => `curves/${encodeURIComponent(id)}.json`
export const curveKey = (r: Pick<FingerResult, 'block' | 'set' | 'rep' | 'hand'>) => `${r.block}/${r.set}/${r.rep}/${r.hand ?? 'both'}`

/** Kraftkurven aus der Einheit lösen: sie machen rund zwei Drittel der Datenmenge aus und kommen in eine eigene Datei. */
export function splitCurves(s: Session): { session: Session; curves?: Record<string, number[]> } {
  const results = s.finger?.results
  if (!results?.some((r) => r.curve?.length)) return { session: s }
  const curves: Record<string, number[]> = {}
  const slim = results.map(({ curve, ...r }) => {
    if (curve?.length) curves[curveKey(r)] = curve
    return r
  })
  return { session: { ...s, finger: { ...s.finger!, results: slim, curves: true } }, curves }
}
