import { expect, test } from 'vitest'
import { FRESH, cardioAt, endOf, fatigueAt, fingerZoneSec, hoursToFresh, impulses, periodLoad, sessionRegions, setsByRegion, systemValue } from '../src/lib/bodyLoad'
import type { FingerResult } from '../src/lib/types'
import { block, cfg, run, session } from './data'

const H = 3_600_000
const max = session({ status: 'done', time: '10:00' }) // 60 min hart: 107 Punkte

test('harte Fingereinheit: danach voll müde, nach 48 h wieder frisch', () => {
  const list = impulses([max], cfg, endOf(max) + 48 * H)
  const now = fatigueAt(list, endOf(max))
  expect(now.fingers).toBeCloseTo(1.07, 1)
  expect(systemValue(now, 'legs')).toBe(0)
  expect(fatigueAt(list, endOf(max) + 48 * H).fingers).toBeLessThan(FRESH)
  expect(fatigueAt(list, endOf(max) + 24 * H).fingers).toBeGreaterThan(FRESH)
  expect(fatigueAt(list, endOf(max) + hoursToFresh(now.fingers!) * H).fingers).toBeCloseTo(FRESH)
  expect(hoursToFresh(0.1)).toBe(0)
})

test('heute Erledigtes ohne Uhrzeit zählt sofort, Geplantes erst ab seinem Zeitpunkt', () => {
  const noon = new Date(2026, 2, 10, 12).getTime()
  const plan = session({ id: 'p', date: '2026-03-11' })
  const list = impulses([session({ status: 'done' }), session({ id: 'x', status: 'skipped' })], cfg, noon, [plan])
  expect(list).toHaveLength(2)
  expect(list[0].at).toBe(noon)
  expect(fatigueAt(list, noon).fingers).toBeCloseTo(1.07, 1)
  expect(fatigueAt(list, noon + 30 * H).fingers).toBeGreaterThan(1.07)
})

test('Ausdauer belastet Beine und Kreislauf, Klettern nicht den Kreislauf', () => {
  const r = run({ status: 'done', time: '09:00', rpe: 5 })
  const at = endOf(r)
  expect(sessionRegions(r, cfg).calf).toBeGreaterThan(sessionRegions(r, cfg).quad!)
  expect(cardioAt(impulses([r], cfg, at), at)).toBeCloseTo(0.67, 1)
  expect(cardioAt(impulses([max], cfg, endOf(max)), endOf(max))).toBe(0)
})

test('Kraftsätze: Haupt- und Hilfsmuskeln, links/rechts einmal, nur Abgehaktes, Dehnen nie', () => {
  const s = session({
    type: 'strength',
    status: 'done',
    finger: undefined,
    exercises: [
      { name: 'Klimmzug mit Gewicht', sets: 4, reps: 5, done: true },
      { name: 'Bankdrücken', sets: 4, reps: 6 },
      { name: 'Lateral Step-down links', sets: 3, reps: 15, done: true },
      { name: 'Lateral Step-down rechts', sets: 3, reps: 15, done: true },
      { name: 'Taube', durationSec: 60, done: true },
    ],
  })
  expect(setsByRegion(s)).toMatchObject({ lats: 4, biceps: 4, 'forearm-flex': 2, quad: 3, glutes: 3 })
  expect(setsByRegion(s).chest).toBeUndefined()
})

test('Krafteinheit ohne Übungen wird gezählt statt geraten', () => {
  const s = session({ type: 'strength', status: 'done', finger: undefined, exercises: [{ name: 'Gym' }] })
  expect(periodLoad([s, { ...s, date: '2026-01-01' }], cfg, '2026-03-01', '2026-03-31')).toEqual({ load: {}, unknown: 1 })
})

test('Zeit unter Last nach Intensität, Aufwärmen getrennt', () => {
  const r = (o: Partial<FingerResult>): FingerResult => ({ block: 1, set: 0, rep: 0, hand: 'left', peakKg: 40, avgKg: 36, durationSec: 10, ...o })
  const s = session({ finger: { blocks: [block({ name: 'Aufwärmen 1' }), block()], results: [r({ block: 0, avgKg: 12 }), r({}), r({ avgKg: 30 }), r({ avgKg: 22 }), r({ avgKg: 10, durationSec: 7 }), r({ hand: 'both', avgKg: 72 })] } })
  expect(fingerZoneSec(s, () => 40)).toEqual({ sec: [7, 10, 10, 30], warmup: 10 })
})
