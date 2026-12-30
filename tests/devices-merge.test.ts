import { expect, test } from 'vitest'
import { getAt, mergeEdit, setAt, type Path } from '../src/lib/merge'
import { applyFileOps, applyOps, type MonthOp } from '../src/lib/outbox'
import { conflictLabel, conflictValue } from '../src/lib/conflicts'
import type { Session } from '../src/lib/types'
import { session } from './data'

const op = (base: Session, mine: Session, seen?: Session): MonthOp => ({ month: '2026-03', upserts: [mine], deletes: [], message: '', base: { a: base }, ...(seen ? { seen: { a: seen } } : {}) })
const run = (list: Session[], ops: MonthOp[]) => {
  const clashes: [string, unknown, unknown][] = []
  const out = applyOps(list, ops, (_, p, m, o) => clashes.push([p.join('.'), m, o]))
  return { s: out[0], clashes }
}
const plan = session()

test('zwei Geräte: Abhaken löscht Notiz und RPE des anderen nicht', () => {
  const { s, clashes } = run([{ ...plan, comment: 'gut', rpe: 4 }], [op(plan, { ...plan, status: 'done' })])
  expect(s).toMatchObject({ status: 'done', comment: 'gut', rpe: 4 })
  expect(clashes).toEqual([])
})
test('gleiches Feld verschieden: eigene Angabe gilt, die andere wird gemeldet', () => {
  const { s, clashes } = run([{ ...plan, rpe: 4 }], [op(plan, { ...plan, rpe: 7 })])
  expect(s.rpe).toBe(7)
  expect(clashes).toEqual([['rpe', 7, 4]])
})
test('eigene Änderungen nacheinander sind kein Widerspruch', () => {
  const b = { ...plan, rpe: 4 }
  const c = { ...plan, rpe: 5 }
  expect(run([plan], [op(plan, b), op(b, c)])).toMatchObject({ s: { rpe: 5 }, clashes: [] })
  // schon hochgeladen, aber noch in der Warteschlange
  expect(run([c], [op(plan, b), op(b, c)])).toMatchObject({ s: { rpe: 5 }, clashes: [] })
  // Ansicht hatte noch den Stand vor der ersten Speicherung
  expect(run([b], [op(plan, c, b)])).toMatchObject({ s: { rpe: 5 }, clashes: [] })
})
test('Übungen: gleiche Liste Eintrag für Eintrag, sonst gilt die eigene', () => {
  const ex = (a: boolean, b: boolean) => [{ name: 'A', done: a }, { name: 'B', done: b }]
  expect(mergeEdit(ex(false, false), ex(true, false), ex(false, true))).toEqual(ex(true, true))
  expect(mergeEdit([{ name: 'A' }], [{ name: 'A' }, { name: 'C' }], [{ name: 'B' }])).toEqual([{ name: 'A' }, { name: 'C' }])
})
test('Tages-Check: Angaben beider Geräte bleiben, ohne base gilt der ganze Eintrag', () => {
  const o = { file: 'checkins/2026.json', message: '', set: { d: { knee: 2 } } }
  expect(applyFileOps({ d: { finger: 1 }, e: {} }, [{ ...o, base: { d: {} } }])).toEqual({ d: { finger: 1, knee: 2 }, e: {} })
  expect(applyFileOps({ d: { finger: 1 } }, [o])).toEqual({ d: { knee: 2 } })
})
test('Wert an einer Stelle lesen und setzen, Beschriftung', () => {
  const p: Path = ['pain', 'knee']
  expect(getAt(setAt(plan, p, 3), p)).toBe(3)
  expect(setAt({ a: { b: 1, c: 2 } }, ['a', 'b'], undefined)).toEqual({ a: { c: 2 } })
  expect([conflictLabel(p), conflictValue(['status'], 'done'), conflictValue(['sleep'], 3)]).toEqual(['Schmerz, Knie', 'erledigt', 'schlecht'])
})
