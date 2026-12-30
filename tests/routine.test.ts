import { expect, test } from 'vitest'
import { routineSec, routineSteps } from '../src/lib/exercises'
import { addWork, doneCount, fullLog, loggedExercise, routineFromSession, workDone, type WorkLog } from '../src/lib/routine'
import type { Exercise, Session } from '../src/lib/types'

const plan = (exercises: Exercise[], o: Partial<Session> = {}) =>
  routineFromSession({ id: 'p', date: '2026-12-28', section: 'health', type: 'mobility', status: 'planned', title: 'Beweglichkeit', exercises, ...o } as Session)
const flow = (r: ReturnType<typeof plan>) => routineSteps(r).slice(1).map((s) => `${s.kind}${s.side ?? ''} ${s.sec}`)

test('Geplante Sätze laufen alle, mit 30 s dazwischen, und zählen in der Dauer', () => {
  const r = plan([{ name: 'Wandgleiten mit Abheben', code: 'wall-slide', sets: 3, durationSec: 40 }, { name: 'Lat-Dehnung', code: 'chair-lat', sets: 2, durationSec: 60 }])
  expect(flow(r)).toEqual(['work 40', 'set 30', 'work 40', 'set 30', 'work 40', 'wait 55', 'prep 5', 'work 60', 'set 30', 'work 60'])
  expect(routineSec(r)).toBe(3 * 40 + 2 * 60 + 3 * 30 + 60) // Übungswechsel zählt 1 min
})

test('Übung für beide Seiten: geplante Sätze gelten je Seite', () => {
  const r = plan([{ name: 'Brust im Türrahmen', code: 'doorway-pec', sets: 2, durationSec: 60 }])
  expect(flow(r)).toEqual(['workR 60', 'side 10', 'workL 60', 'side 10', 'workR 60', 'side 10', 'workL 60'])
  expect(loggedExercise(r.items[0], 0, fullLog(r))).toMatchObject({ sets: 4, durationSec: 60, done: true })
})

test('«links» und «rechts» getrennt geplant: nur die genannte Seite, dazwischen Seitenwechsel', () => {
  const r = plan([
    { name: 'Rotation links', code: 'open-book', sets: 2, durationSec: 60 },
    { name: 'Rotation rechts', code: 'open-book', sets: 2, durationSec: 60 },
    { name: 'Knie zur Wand links', code: 'knee-to-wall', sets: 1, durationSec: 60 },
  ])
  expect(flow(r)).toEqual(['workL 60', 'set 30', 'workL 60', 'side 10', 'workR 60', 'set 30', 'workR 60', 'wait 55', 'prep 5', 'workL 60'])
  expect(loggedExercise(r.items[0], 0, fullLog(r))).toMatchObject({ sets: 2, done: true })
})

test('Zwei Sätze einer Übung ohne Seiten sind keine zwei Seiten; Rumpf pausiert 15 s', () => {
  expect(flow(plan([{ name: 'Wand-Frosch', code: 'wall-frog', sets: 2, durationSec: 90 }]))).toEqual(['work 90', 'set 30', 'work 90'])
  const core = plan([{ name: 'Seitstütz links', code: 'side-plank-l', sets: 2, durationSec: 45 }], { type: 'strength' })
  expect(flow(core)).toEqual(['work 45', 'set 15', 'work 45'])
  expect(routineSec(core)).toBe(105)
})

test('Gespeichert wird die gemachte Zeit, Weggetipptes gilt nicht als gemacht', () => {
  const r = plan([{ name: 'Wandgleiten', code: 'wall-slide', sets: 3, durationSec: 40 }, { name: 'Brust im Türrahmen', code: 'doorway-pec', sets: 1, durationSec: 60 }, { name: 'Lat-Dehnung', code: 'chair-lat', sets: 2, durationSec: 60 }])
  expect(workDone({ sec: 40, item: 0 }, 38)).toBeUndefined()
  expect(workDone({ sec: 40, item: 0 }, 22.4)).toEqual({ item: 0, set: 0, sec: 18 })
  const log: WorkLog[] = [{ item: 0, set: 0, sec: 40 }, { item: 0, set: 1, sec: 18 }, { item: 1, set: 0, side: 'R', sec: 60 }]
  expect(doneCount(log)).toBe(2)
  // Nochmals gemacht ersetzt den alten Eintrag
  expect(addWork(log, { item: 0, set: 1, sec: 40 }).filter((l) => l.item === 0).map((l) => l.sec)).toEqual([40, 40])
  expect(loggedExercise(r.items[0], 0, log)).toMatchObject({ sets: 2, durationSec: 29, notes: '40 s, 18 s', done: true })
  expect(loggedExercise(r.items[1], 1, log)).toMatchObject({ sets: 1, durationSec: 60, notes: 'rechts 60 s', done: true })
  expect(loggedExercise(r.items[2], 2, log)).toMatchObject({ sets: 2, durationSec: 60, done: false })
})
