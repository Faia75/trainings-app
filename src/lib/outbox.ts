// Warteschlange: jede Änderung liegt zuerst hier und wird erst nach bestätigtem Hochladen entfernt.
import { getAt, mergeEdit, same, type Path } from './merge'
import type { FingerResult, Session } from './types'

/** Änderung an einer Monatsdatei (sessions/YYYY-MM.json). */
export interface MonthOp {
  month: string
  upserts: Session[]
  deletes: string[]
  message: string
  /** Stand je Einheit, von dem aus geändert wurde: Nur die eigenen Änderungen gehen hoch. */
  base?: Record<string, Session>
  /** Stand auf diesem Gerät beim Speichern, falls er von base abweicht. */
  seen?: Record<string, Session>
}
/** Einträge in einer anderen JSON-Datei setzen (Kraftkurven, Tages-Check). */
export interface FileOp {
  file: string
  set: Record<string, unknown>
  message: string
  base?: Record<string, unknown>
}
export type Op = MonthOp | FileOp
export const isFileOp = (o: Op): o is FileOp => 'file' in o
export const opPath = (o: Op) => (isFileOp(o) ? o.file : `sessions/${o.month}.json`)

export const sortSessions = (l: Session[]) => l.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))

/** Meldet ein Feld, das auf zwei Geräten verschieden geändert wurde. */
export type Clash = (id: string, path: Path, mine: unknown, other: unknown) => void

const applyOne = <T,>(cur: T | undefined, base: T | undefined, mine: T, clash?: (path: Path, m: unknown, o: unknown) => void): T =>
  cur !== undefined && base !== undefined ? (mergeEdit(base, mine, cur, clash) as T) : mine

/** Idempotent: kann beliebig oft auf dieselbe Liste angewendet werden. */
export const applyOp = (list: Session[], op: MonthOp, clash?: Clash) => {
  const drop = new Set([...op.deletes, ...op.upserts.map((x) => x.id)])
  const next = op.upserts.map((s) => applyOne(list.find((x) => x.id === s.id), op.base?.[s.id], s, clash && ((p, m, o) => !same(getAt(op.seen?.[s.id], p), o) && clash(s.id, p, m, o))))
  return sortSessions([...list.filter((x) => !drop.has(x.id)), ...next])
}
export const applyFileOp = (data: Record<string, unknown>, op: FileOp, clash?: Clash) => ({
  ...data,
  ...Object.fromEntries(Object.entries(op.set).map(([k, v]) => [k, applyOne(data[k], op.base?.[k], v, clash && ((p, m, o) => clash(k, p, m, o)))])),
})

/** Mehrere Änderungen nacheinander. Was eine spätere eigene Änderung schon so gesetzt hat, ist kein Widerspruch. */
export function applyOps(list: Session[], ops: MonthOp[], clash?: Clash): Session[] {
  return ops.reduce(
    (l, op, i) =>
      applyOp(l, op, clash && ((id, p, m, o) => !ops.slice(i + 1).some((x) => x.upserts.some((u) => u.id === id && same(getAt(u, p), o))) && clash(id, p, m, o))),
    list,
  )
}
export function applyFileOps(data: Record<string, unknown>, ops: FileOp[], clash?: Clash): Record<string, unknown> {
  return ops.reduce((d, op, i) => applyFileOp(d, op, clash && ((k, p, m, o) => !ops.slice(i + 1).some((x) => k in x.set && same(getAt(x.set[k], p), o)) && clash(k, p, m, o))), data)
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
