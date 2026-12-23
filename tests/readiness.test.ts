import { expect, test } from 'vitest'
import { advise, applyAdvice, fewerSets, nextFreeDay } from '../src/lib/readiness'
import { block, cfg, run, session } from './data'

const action = (...a: Parameters<typeof advise>) => advise(...a)?.action

test.each([
  [1, undefined],
  [2, 'easyFinger'],
  [3, 'easyFinger'],
  [4, 'skip'],
])('Finger %i/10 bei Max-Training -> %s', (finger, want) => expect(action(session(), { finger }, [], cfg)).toBe(want))

test('stechender Schmerz stoppt auch bei tiefem Wert', () => expect(action(session(), { finger: 1, sharp: true }, [], cfg)).toBe('skip'))
test('Knie: 3–4 kein Laufen, 5 oder geschwollen Beine pausieren', () => {
  expect(action(run(), { knee: 2 }, [], cfg)).toBeUndefined()
  expect(action(run(), { knee: 3 }, [], cfg)).toBe('skip')
  expect(action(run({ type: 'ride' }), { knee: 4 }, [], cfg)).toBeUndefined()
  expect(action(run({ type: 'ride' }), { knee: 5 }, [], cfg)).toBe('skip')
  expect(action(run({ type: 'ride' }), { knee: 1, swollen: true }, [], cfg)).toBe('skip')
})
test('Schlaf oder Müdigkeit kürzt, beides verschiebt', () => {
  expect(action(session(), { sleep: 3 }, [], cfg)).toBe('fewer')
  expect(action(session(), { tired: 3 }, [], cfg)).toBe('fewer')
  expect(action(session(), { sleep: 3, tired: 3 }, [], cfg)).toBe('postpone')
})
test('die strengste Regel gilt', () => expect(action(session(), { finger: 5, sleep: 3 }, [], cfg)).toBe('skip'))
test('eigene Grenzen zählen', () => expect(action(session(), { finger: 2 }, [], { ...cfg, readiness: { fingerEasy: 3 } })).toBeUndefined())
test('Blackroll und Physio bleiben unberührt', () => {
  expect(advise(session({ type: 'rehab', section: 'health', title: 'Blackroll Oberschenkel', finger: undefined }), { knee: 6 }, [], cfg)).toBeNull()
})
test('weniger Sätze: Aufwärmen bleibt, beide Hände gleich oft', () => {
  const s = fewerSets(session({ finger: { blocks: [block({ name: 'Aufwärmen 1' }), block({ reps: 10 }), block({ sets: 3 })] } }))
  expect(s.finger!.blocks.map((b) => [b.sets, b.reps])).toEqual([[1, 6], [1, 6], [2, 6]])
})
test('leichte Einheit behält id und Datum', () => {
  const s = session()
  const a = advise(s, { finger: 3 }, [], cfg)!
  expect(applyAdvice(s, a, [], cfg)).toMatchObject({ id: 'a', date: s.date, intensity: 'easy' })
})
test('Verschieben sucht einen Tag mit Abstand zum nächsten harten Fingerreiz', () => {
  expect(nextFreeDay(session(), [session({ id: 'b', date: '2026-03-12' })], cfg)).toBe('2026-03-14')
})
test('ohne eingetragene Intensität gilt die übliche der Kategorie', () => {
  expect(action(session({ type: 'board', intensity: undefined, finger: undefined }), { finger: 2 }, [], cfg)).toBe('postpone')
  expect(advise(session({ type: 'rope', finger: undefined }), { finger: 2 }, [], cfg)?.text).toBe(advise(session({ type: 'boulder', finger: undefined }), { finger: 2 }, [], cfg)?.text)
})
test('Ellbogen, Schulter und Rücken', () => {
  const pull = session({ type: 'strength', finger: undefined, intensity: undefined })
  expect(action(pull, { elbow: 1 }, [], cfg)).toBeUndefined()
  expect(advise(pull, { elbow: 2 }, [], cfg)?.text).toContain('schmerzfrei')
  expect(action(pull, { shoulder: 4 }, [], cfg)).toBe('skip')
  expect(action(session({ type: 'campus', finger: undefined }), { elbow: 2 }, [], cfg)).toBe('postpone')
  expect(action(run(), { elbow: 6 }, [], cfg)).toBeUndefined()
})
test('Knie hat nach langer Ausdauer reagiert: Hinweis nur ab dieser Dauer', () => {
  const past = run({ id: 'p', date: '2026-03-05', status: 'done', durationMin: 90, pain: { knee: 0, kneeNext: 4 } })
  expect(advise(run({ durationMin: 100 }), undefined, [past], cfg)).toMatchObject({ text: 'Besser unter 1 h 30 bleiben', why: expect.stringContaining('Knie 4/10') })
  expect(advise(run({ durationMin: 60 }), undefined, [past], cfg)).toBeNull()
})
