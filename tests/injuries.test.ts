import { expect, test } from 'vitest'
import { addToSession, belongsTo, doneDays, dueExercises, dueQuestions, loadRows, loadsPart, painAfter, plannedDays, reactionOf, rehabSession, toExercises, trackedParts, withReaction } from '../src/lib/injuries'
import { exerciseSteps } from '../src/lib/exerciseLog'
import { advise } from '../src/lib/readiness'
import { isLegStrength } from '../src/lib/recovery'
import type { Injury, Pain } from '../src/lib/types'
import { cfg, run, session } from './data'

// 2026-03-09 ist ein Montag
const injury = (o: Partial<Injury> = {}): Injury => ({
  id: 'i',
  name: 'Schulter rechts',
  part: 'shoulder',
  since: '2026-03-01',
  exercises: [
    { id: 'a', name: 'Schulter-Aussenrotation Seitenlage', code: 'side-er', sets: 3, reps: 15, each: true, days: [0, 2, 4] },
    { id: 'b', name: 'Blackroll Rücken', sec: 300, days: [0, 1, 2, 3, 4, 5, 6] },
  ],
  questions: [{ id: 'q', text: 'Auf der Seite schlafen?', kind: 'yesno', every: 'week' }],
  ...o,
})

test('Reha-Übungen nach Wochentag, ohne was heute schon in einer anderen Einheit steht', () => {
  const due = (day: string, l = [] as ReturnType<typeof session>[]) => dueExercises(injury(), l, day).map((e) => e.id)
  expect(due('2026-03-09')).toEqual(['a', 'b'])
  expect(due('2026-03-10')).toEqual(['b'])
  const other = session({ date: '2026-03-09', type: 'rehab', section: 'health', finger: undefined, exercises: [{ name: 'Aussenrotation links', code: 'side-er' }] })
  expect(due('2026-03-09', [other])).toEqual(['b'])
  expect(due('2026-03-09', [{ ...other, status: 'skipped' }])).toEqual(['a', 'b'])
})
test('Reha-Einheit: je Seite getrennt, nur Rollen ist eine Gewohnheit', () => {
  const i = injury()
  expect(toExercises(i.exercises).map((e) => e.name)).toEqual(['Schulter-Aussenrotation Seitenlage links', 'Schulter-Aussenrotation Seitenlage rechts', 'Blackroll Rücken'])
  const roll = rehabSession(i, [i.exercises[1]], '2026-03-09', 'x', 'done')
  expect(roll).toMatchObject({ habit: true, part: 'shoulder', injuryId: 'i', exercises: [{ done: true }] })
  const both = addToSession(roll, rehabSession(i, [i.exercises[0]], '2026-03-09', 'y', 'done'))
  expect(both.habit).toBeUndefined()
  expect(both.exercises).toHaveLength(3)
  expect(dueExercises(i, [both], '2026-03-09')).toEqual([])
  expect(doneDays(i.exercises[0], [both], '2026-03-10')).toBe(1)
  // Schulter-Reha belastet die Beine nicht, alte Einträge ohne Stelle schon
  expect(isLegStrength(both)).toBe(false)
  expect(isLegStrength({ ...both, part: undefined })).toBe(true)
})
test('Fragen: wöchentlich erst nach sieben Tagen wieder, heutige Antwort bleibt änderbar', () => {
  const due = (day: string, checks = {}) => dueQuestions(injury(), checks, day).length
  expect(due('2026-03-10')).toBe(1)
  expect(due('2026-03-10', { '2026-03-10': { answers: { q: 1 } } })).toBe(1)
  expect(due('2026-03-15', { '2026-03-10': { answers: { q: 0 } } })).toBe(0)
  expect(due('2026-03-17', { '2026-03-10': { answers: { q: 0 } } })).toBe(1)
})
test('Verfolgte Stellen: Knie gehört dazu, bis es als verheilt gilt', () => {
  const knee = injury({ id: 'k', part: 'knee' })
  expect(trackedParts(cfg)).toEqual(['knee'])
  expect(trackedParts({ ...cfg, injuries: [injury()] })).toEqual(['knee', 'shoulder'])
  expect(trackedParts({ ...cfg, injuries: [injury(), { ...knee, healed: '2026-03-01' }] })).toEqual(['shoulder'])
})
test('Schmerz je Stelle: alte Felder für Knie und Finger, sonst parts', () => {
  expect(withReaction({ finger: 1 }, 'knee', { h1: 3, next: undefined })).toEqual({ finger: 1, knee1h: 3 })
  expect(withReaction(undefined, 'finger', { during: 2, next: 1 })).toEqual({ finger: 2, parts: { finger: { next: 1 } } })
  const p = withReaction(withReaction(undefined, 'back', { during: 2 }), 'back', { next: 4 })
  expect(reactionOf(p, 'back')).toEqual({ during: 2, next: 4 })
  expect(painAfter(run({ status: 'done', pain: p }), 'back')).toBe(4)
})
test('Belastung: ruhig bis, Reaktion ab, Tages-Check vom Folgetag zählt', () => {
  const ski = (date: string, durationMin: number, pain?: Pain) => run({ id: date, type: 'xcski', date, status: 'done', durationMin, pain })
  const l = [ski('2026-03-01', 70, { knee1h: 0 }), ski('2026-03-03', 150, { knee: 0, knee1h: 4 }), ski('2026-03-05', 120), ski('2026-03-07', 200)]
  const checks = { '2026-03-06': { knee: 1 } }
  expect(painAfter(l[2], 'knee', checks)).toBe(1)
  expect(loadRows(l, checks, 'knee', 3, '2026-01-01')).toMatchObject([{ type: 'xcski', n: 3, calmMax: 120, reactMin: 150, worst: 4 }])
  expect(loadRows(l, checks, 'finger', 2, '2026-01-01')).toEqual([])
  expect([35, 70].map((durationMin) => loadsPart('knee', { type: 'xcski', durationMin }))).toEqual([false, true])
  expect(loadsPart('ankle', { type: 'ride', durationMin: 200 })).toBe(false)
})
test('Heute: Hinweis und Regeln auch für andere Stellen', () => {
  const past = session({ id: 'p', date: '2026-03-05', type: 'boulder', status: 'done', finger: undefined, durationMin: 120, pain: { parts: { shoulder: { next: 4 } } } })
  const plan = session({ type: 'boulder', finger: undefined, intensity: 'easy', durationMin: 150 })
  expect(advise(plan, undefined, [past], { ...cfg, injuries: [injury()] })).toMatchObject({ text: 'Besser unter 2 h bleiben', why: 'Schulter 4/10 nach 2 h Bouldern am 5.3.' })
  expect(advise(plan, undefined, [past], cfg)).toBeNull()
  expect(advise(run(), { ankle: 3 }, [], cfg)).toMatchObject({ action: 'skip', why: 'Fuss 3/10' })
})
test('Reha-Übung steigern: Schmerz der verletzten Stelle entscheidet', () => {
  const i = injury()
  const done = ['2026-03-02', '2026-03-04'].map((d) => rehabSession(i, [i.exercises[0]], d, d, 'done'))
  const plan = [rehabSession(i, [i.exercises[0]], '9999-12-31', 'p', 'planned')]
  const step = (a: number, b: number) => exerciseSteps(plan, done, { '2026-03-03': { shoulder: a }, '2026-03-05': { shoulder: b } }, 'shoulder')[0]
  expect(step(0, 1)).toMatchObject({ change: 'up', leg: true })
  expect(step(0, 3)).toMatchObject({ change: 'same', why: 'Schulter 3/10 am 5.3.' })
})
test('Auswertung: Zuordnung zur Verletzung und vorgesehene Tage im Zeitraum', () => {
  const i = injury({ since: '2026-03-04' })
  const knee = injury({ id: 'k', part: 'knee' })
  const old = session({ type: 'physio', section: 'health' })
  expect([belongsTo(knee, old), belongsTo(i, old)]).toEqual([true, false])
  expect(belongsTo(i, { ...old, injuryId: 'i' })).toBe(true)
  expect(belongsTo(knee, session({ type: 'boulder' }))).toBe(false)
  // Mo, Mi, Fr: ab Mittwoch 4.3. bis Montag 9.3. sind das drei Tage
  expect(plannedDays(i.exercises[0], i.since, '2026-03-09', 30)).toBe(3)
  expect(plannedDays(i.exercises[0], i.since, '2026-03-09', 3)).toBe(1)
  const done = rehabSession(i, [i.exercises[0]], '2026-03-02', 'd', 'done')
  expect([7, 30].map((n) => doneDays(i.exercises[0], [done], '2026-03-09', n))).toEqual([0, 1])
})
test('verschobene Reha meldet sich am alten Tag nicht nochmals', () => {
  const i = injury()
  const own = (o: object) => ({ ...rehabSession(i, [i.exercises[0]], '2026-03-09', 'x', 'planned'), ...o })
  const due = (s: ReturnType<typeof own>) => dueExercises(i, [s], '2026-03-09').map((e) => e.id)
  expect(due(own({ date: '2026-03-10', movedFrom: '2026-03-09' }))).toEqual(['b'])
  expect(due(own({ date: '2026-03-10', id: 'fab-plan-2026-03-09-reha' }))).toEqual(['b'])
  expect(due(own({ date: '2026-03-10' }))).toEqual(['a', 'b'])
  // Auf Vorschlag ausgelassen: heute nicht gleich wieder anbieten
  expect(due(own({ status: 'skipped', adjusted: 'Beine pausieren' }))).toEqual(['b'])
})
