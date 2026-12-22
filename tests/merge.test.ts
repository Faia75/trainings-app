import { expect, test } from 'vitest'
import { merge3, same } from '../src/lib/merge'
import { applyOp, curveKey, splitCurves } from '../src/lib/outbox'
import { session } from './data'

test('merge3: beide Seiten ändern verschiedene Felder', () => {
  expect(merge3({ a: 1, f: { l: 1, r: 1 } }, { a: 2, f: { l: 1, r: 1 } }, { a: 1, f: { l: 9, r: 1 } })).toEqual({ a: 2, f: { l: 9, r: 1 } })
})
test('merge3: gleiches Feld, eigene Änderung gewinnt', () => {
  expect(merge3({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 })
})
test('merge3: Listen mit id werden Eintrag für Eintrag zusammengeführt', () => {
  const base = [{ id: '1', t: 'x' }, { id: '2', t: 'y' }]
  const mine = [{ id: '1', t: 'x' }, { id: '3', t: 'neu' }] // 2 gelöscht, 3 neu
  const theirs = [{ id: '1', t: 'extern' }, { id: '2', t: 'y' }, { id: '4', t: 'auch neu' }]
  expect(merge3(base, mine, theirs)).toEqual([{ id: '1', t: 'extern' }, { id: '3', t: 'neu' }, { id: '4', t: 'auch neu' }])
})
test('merge3: Testverlauf ohne id behält beide neuen Einträge', () => {
  expect(merge3([{ kg: 1 }], [{ kg: 1 }, { kg: 2 }], [{ kg: 1 }, { kg: 3 }])).toEqual([{ kg: 1 }, { kg: 3 }, { kg: 2 }])
})
test('merge3: gelöschter Schlüssel bleibt gelöscht', () => {
  expect(merge3({ a: 1, b: 1 }, { a: 1 }, { a: 5, b: 1 })).toEqual({ a: 5 })
})
test('same ignoriert Reihenfolge und undefined', () => {
  expect(same({ a: 1, b: undefined, c: [1] }, { c: [1], a: 1 })).toBe(true)
})
test('Warteschlange lässt sich mehrfach anwenden', () => {
  const op = { month: '2026-03', upserts: [session({ id: 'x' })], deletes: ['weg'], message: '' }
  const once = applyOp([session({ id: 'weg' }), session({ id: 'x', title: 'alt' })], op)
  expect(once.map((s) => s.title)).toEqual(['Finger'])
  expect(applyOp(once, op)).toEqual(once)
})
test('Kraftkurven werden aus der Einheit gelöst', () => {
  const r = { block: 0, set: 0, rep: 1, hand: 'left' as const, peakKg: 30, avgKg: 28, durationSec: 10, curve: [1, 2] }
  const { session: s, curves } = splitCurves(session({ finger: { blocks: [], results: [r] } }))
  expect(s.finger!.curves).toBe(true)
  expect(s.finger!.results![0]).not.toHaveProperty('curve')
  expect(curves).toEqual({ [curveKey(r)]: [1, 2] })
})
