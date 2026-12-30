import { expect, test } from 'vitest'
import { sessionIcon } from '../src/lib/categories'
import { attemptPace } from '../src/lib/pace'
import { beatAt, beatShort, loadRange, rhythmOf, shortOf, splitNotes } from '../src/lib/planText'
import { groupsOf, lastComment, lastTime, nextSet, painfulExercises, restAfter } from '../src/lib/sets'
import type { Session } from '../src/lib/types'
import { adapted, startOptions, startQuery } from '../src/lib/workout'
import { session } from './data'

const strength = (o: Partial<Session>) => session({ type: 'strength', finger: undefined, title: 'Kraft', ...o })
const item = (name: string, sets: boolean[], o = {}) => ({ name, sets: sets.map((done) => ({ done })), ...o })

test('Plannotizen: Zeilen mit Übungsname gehören zur Übung', () => {
  const r = splitNotes('Zweck: locker\nWandgleiten: Rippen unten', [{ name: 'Wandgleiten mit Abheben' }, { name: 'Taube' }])
  expect(r).toEqual({ general: 'Zweck: locker', per: ['Rippen unten', undefined] })
})

test('Takt aus dem Text lesen und mitlaufen lassen', () => {
  const r = rhythmOf('Rücken am Boden. 10 s Ferse drücken, 20 s tiefer sinken lassen, wiederholen.')!
  expect(r.map((b) => b.sec)).toEqual([10, 20])
  expect(r.map(beatShort)).toEqual(['drücken', 'sinken lassen'])
  expect(beatAt(r, 0)).toEqual({ i: 0, n: 0, left: 10 })
  expect(beatAt(r, 45)).toEqual({ i: 1, n: 3, left: 15 })
  expect(rhythmOf('30 s halten.')).toBeUndefined()
})

test('Last: Spanne, einzelne Zahl, keine Angabe', () => {
  expect(loadRange('40–50 kg, RPE 6–7')).toEqual({ lo: 40, hi: 50 })
  expect(loadRange('+7,5 kg')).toEqual({ lo: 7.5, hi: 7.5 })
  expect(loadRange('RPE 7')).toBeUndefined()
})

test('Kurzfassung: ein Satz je Übung, geplante hat Vorrang, Beschreibung in Worten wird nicht geraten', () => {
  const s = strength({ durationMin: 60, exercises: [{ name: 'Rudern', sets: 3, reps: 8 }, { name: 'Drücken', sets: 3, reps: 8 }] })
  expect(shortOf(s)).toMatchObject({ durationMin: 20, shortened: true, exercises: [{ sets: 1 }, { sets: 1 }] })
  expect(shortOf({ ...s, notes: 'Kurz: 20 min, nur Rudern 2×8' })).toBeUndefined()
  expect(shortOf({ ...s, notes: 'Kurz: nur Rudern', short: { durationMin: 15, exercises: [{ name: 'Rudern', sets: 2 }] } })).toMatchObject({ durationMin: 15, exercises: [{ sets: 2 }] })
})

test('Kraft im Wechsel: reihum, Pause erst nach der Runde und nie nach dem letzten Satz', () => {
  const items = [item('A', [true, false], { group: 'x' }), item('B', [false, false], { group: 'x' }), item('C links', [false]), item('C rechts', [false])]
  expect(groupsOf(items)).toEqual([[0, 1], [2, 3]])
  expect(nextSet(items)).toEqual({ i: 1, k: 0 })
  expect(restAfter(items, { i: 0, k: 0 })).toBe(false)
  items[1].sets[0].done = true
  expect(nextSet(items)).toEqual({ i: 0, k: 1 })
  expect(restAfter(items, { i: 1, k: 0 })).toBe(true)
  expect(restAfter([item('A', [true])], { i: 0, k: 0 })).toBe(false)
})

test('Letztes Mal, Schmerz je Übung und letzte Notiz', () => {
  const old = strength({ id: 'alt', date: '2026-03-01', status: 'done', comment: 'Bank war hoch', exercises: [{ name: 'Rudern', code: 'db-row', done: true, pain: 4, setsDetail: [{ kg: 20, reps: 8 }] }] })
  const next = strength({ id: 'neu', exercises: [{ name: 'Rudern', code: 'db-row', sets: 3, reps: 8 }] })
  expect(lastTime([old], next.exercises![0])).toMatchObject({ date: '2026-03-01', pain: 4, sets: [{ kg: 20, reps: 8 }] })
  expect(painfulExercises(next, [old], 3)).toHaveLength(1)
  expect(painfulExercises(next, [old], 5)).toHaveLength(0)
  expect(lastComment([old], next)).toEqual({ text: 'Bank war hoch', date: '2026-03-01' })
})

test('Startwahl: weglassen und weniger tief gehen über die Adresse', () => {
  const o = { short: true, omit: [0], shallow: [1] }
  expect(startOptions(new URLSearchParams(startQuery(o)))).toMatchObject(o)
  const s = strength({ exercises: [{ name: 'A', sets: 1 }, { name: 'B', sets: 1 }] })
  expect(adapted(s, { omit: [0] }).exercises!.map((e) => e.name)).toEqual(['B'])
})

test('Tempo beim Klettern braucht drei Einträge mit Uhrzeit', () => {
  const p = (at: string) => ({ grade: '6a', result: 'top', at }) as never
  expect(attemptPace([p('10:00:00'), p('10:05:00')])).toBeUndefined()
  expect(attemptPace([p('10:00:00'), p('10:05:00'), p('10:10:00')])).toEqual({ restMin: 5, perHour: 12 })
})

test('Symbol: Reha am Bein zeigt ein Bein, an anderen Stellen das Pflaster', () => {
  expect(sessionIcon({ type: 'rehab' })).toBe('🦵')
  expect(sessionIcon({ type: 'rehab', part: 'ankle' })).toBe('🦵')
  expect(sessionIcon({ type: 'rehab', part: 'elbow' })).toBe('🩹')
  expect(sessionIcon({ type: 'board' })).toBe('🪵')
})
