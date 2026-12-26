import { expect, test } from 'vitest'
import { applyExStep, exerciseHistory, exerciseSteps, normHold, setsOf, setsText, setText, type ExStep } from '../src/lib/exerciseLog'
import { levelRows, styleRows, trend, type Entry } from '../src/lib/climbStats'
import { forecastDays, formLabel, type FormDay } from '../src/lib/form'
import { habitRows, isHabit } from '../src/lib/habits'
import { healthNotes, mean, mergeHealth, sleepGrade } from '../src/lib/health'
import { stepsMin, stepText } from '../src/lib/steps'
import { normalize } from '../src/lib/categories'
import type { Pain, Problem, Session } from '../src/lib/types'
import { cfg, run, session } from './data'

const knee = (date: string, reps: number, pain?: Pain, o: Partial<Session> = {}) =>
  session({ id: date, date, section: 'health', type: 'rehab', title: 'Knie-Kraft', status: 'done', finger: undefined, pain, exercises: [{ name: 'Reverse Nordics', sets: 3, reps, done: true }], ...o })

test('Knie-Übung: mehr Wiederholungen erst, wenn das Knie zweimal ruhig blieb', () => {
  const plan = [knee('2026-03-20', 6, undefined, { status: 'planned' })]
  const step = (...all: Session[]) => exerciseSteps(plan, all)[0]
  const two = [knee('2026-03-01', 6), knee('2026-03-03', 6)]
  const calm = { knee: 1, kneeNext: 1 }
  expect(step(knee('2026-03-01', 6, calm))).toMatchObject({ change: 'same' })
  expect(step(knee('2026-03-01', 6, calm), knee('2026-03-03', 6, calm))).toMatchObject({ change: 'up', from: '3 × 6', to: '3 × 7', leg: true })
  expect(step(knee('2026-03-01', 6), knee('2026-03-03', 6))).toMatchObject({ change: 'same', why: expect.stringContaining('keine Schmerzangabe') })
  expect(step(knee('2026-03-01', 6, calm), knee('2026-03-03', 6, { knee: 1, kneeNext: 3 }))).toMatchObject({ change: 'same' })
  expect(step(knee('2026-03-01', 6, calm), knee('2026-03-03', 6, { knee: 5 }))).toMatchObject({ change: 'down', to: '3 × 4' })
  expect(step(knee('2026-03-01', 6, calm), knee('2026-03-03', 4, calm))).toMatchObject({ change: 'same', why: expect.stringContaining('nicht alles geschafft') })
  // Schmerz erst nach langer Ausdauer oder im Tages-Check: nicht steigern, aber die Übung auch nicht kürzen
  const ski = run({ id: 'x', type: 'xcski', date: '2026-03-04', status: 'done', durationMin: 150, pain: { knee1h: 5 } })
  expect(exerciseSteps(plan, [...two, ski])[0]).toMatchObject({ change: 'same', why: 'Knie 5/10 nach Langlauf am 4.3.' })
  expect(exerciseSteps(plan, two, { '2026-03-02': { knee: 0 }, '2026-03-04': { knee: 1 } })[0]).toMatchObject({ change: 'up' })
  expect(exerciseSteps(plan, two, { '2026-03-02': { knee: 0 }, '2026-03-04': { knee: 3 } })[0]).toMatchObject({ change: 'same' })
  const s = step(knee('2026-03-01', 6, calm), knee('2026-03-03', 6, calm))
  expect(applyExStep(plan[0].exercises![0], new Map<string, ExStep>([[s.key, s]]))).toMatchObject({ sets: 3, reps: 7 })
})
test('Übungsverlauf: schwächere Seite zählt, Dehnungen nicht', () => {
  const h = exerciseHistory([
    knee('2026-03-01', 0, undefined, {
      exercises: [
        { name: 'Lateral Step-down links', sets: 3, reps: 15, done: true },
        { name: 'Lateral Step-down rechts', setsDetail: [{ reps: 15 }, { reps: 12 }], done: true },
        { name: 'Band-Mobilisation Sprunggelenk links', code: 'ankle-band-mob', sets: 3, reps: 10, done: true },
        { name: 'Reverse Nordics', sets: 3, reps: 6 },
      ],
    }),
  ])
  expect(h.map((x) => [x.key, x.days.map((d) => d.reps)])).toEqual([['step-down', [27]]])
})
test('Halteübungen zählen in Sekunden, auch alte Einträge mit Wiederholungen', () => {
  const old = { name: 'L-Sitz am Boden', code: 'l-sit-floor', sets: 3, reps: 15, setsDetail: [{ reps: 15 }, { reps: 15 }, { reps: 12 }], done: true }
  expect(normHold(old)).toEqual({ name: 'L-Sitz am Boden', code: 'l-sit-floor', sets: 3, durationSec: 15, setsDetail: [{ sec: 15 }, { sec: 15 }, { sec: 12 }], done: true })
  expect(setsText(setsOf(old))).toBe('15, 15, 12 s')
  expect(setsText(setsOf({ name: 'Plank', sets: 2, durationSec: 60 }))).toBe('2 × 60 s')
  expect([{ kg: 5, sec: 20 }, { kg: 20, reps: 4 }, {}].map(setText)).toEqual(['5 kg × 20 s', '20 kg × 4', '–'])
  const pullup = { name: 'Klimmzug mit Gewicht', code: 'weighted-pullup', sets: 1, setsDetail: [{ kg: 20, reps: 4 }] }
  expect(normHold(pullup)).toBe(pullup)
  const s = knee('2026-03-01', 0, undefined, { type: 'strength', section: 'climbing', exercises: [old] })
  expect(exerciseHistory([s])).toMatchObject([{ key: 'l-sit-floor', hold: true, days: [{ reps: 42 }] }])
  // Keine Vorschläge mit Wiederholungen für Halteübungen
  expect(exerciseSteps([{ ...s, status: 'planned' }], [s])).toEqual([])
})

const entry = (o: Partial<Problem>, date = '2026-03-01'): Entry => ({ date, p: { grade: '', sent: true, result: 'top', attempts: 2, ...o } })
test('Fortschritt je Farbe: schwer zuerst, Quoten und Versuche', () => {
  const l = [entry({ color: 'rot' }), entry({ color: 'rot', sent: false, result: 'project', attempts: 5 }), entry({ color: 'blau', result: 'flash', attempts: 1 })]
  expect(levelRows(l, cfg)).toMatchObject([
    { label: 'rot', n: 2, sent: 1, flash: 0, tries: 2 },
    { label: 'blau', n: 1, sent: 1, flash: 1, tries: 1 },
  ])
})
test('Stärken: Vergleich mit gleich schweren Bouldern, Trend nur bei genug Einträgen', () => {
  const l = [...Array(8)].flatMap((_, i) => [entry({ color: 'rot', steepness: 'slab' }), entry({ color: 'rot', steepness: 'overhang', sent: i < 4 })])
  expect(styleRows(l, cfg, 'steepness')).toMatchObject([{ label: 'Slab', sent: 100, diff: 25 }, { label: 'Überhang', sent: 50, diff: -25 }])
  expect(trend(l, l.slice(0, 2), cfg)).toBeUndefined()
  expect(trend(l.filter((e) => e.p.steepness === 'slab'), l.filter((e) => e.p.steepness === 'overhang'), cfg)).toEqual({ sent: 50, n: 8 })
})

test('Fitness: tief und gefallen heisst Wiedereinstieg, nicht stark ermüdet', () => {
  const rows = (from: number, to: number): FormDay[] => Array.from({ length: 85 }, (_, i) => ({ date: `${i}`, fitness: from + ((to - from) * i) / 84, fatigue: 60, form: -40, planned: false }))
  expect(formLabel(rows(50, 15), 84)).toMatchObject({ label: 'restart' })
  expect(formLabel(rows(15, 15), 84)).toMatchObject({ label: 'low' })
  expect(formLabel(rows(50, 50), 84).label).not.toBe('restart')
})
test('freie Woche: die Vorschau endet davor', () => {
  expect(forecastDays('2026-03-10', 14, ['2026-03-16'])).toBe(5)
  expect(forecastDays('2026-03-10', 14, ['2026-03-09'])).toBe(0)
  expect(forecastDays('2026-03-10', 14)).toBe(14)
})

test('Gewohnheiten: Blackroll automatisch, Tage bis heute zählen', () => {
  const roll = (date: string, status: Session['status']) => session({ id: date, date, status, type: 'rehab', section: 'health', title: 'Blackroll', finger: undefined })
  expect(isHabit(roll('2026-03-09', 'done'))).toBe(true)
  expect(isHabit({ ...roll('2026-03-09', 'done'), habit: false })).toBe(false)
  const r = habitRows([roll('2026-03-09', 'done'), roll('2026-03-10', 'planned'), roll('2026-03-11', 'planned')], '2026-03-09', '2026-03-15', '2026-03-10')
  expect(r).toMatchObject([{ done: 1, total: 2 }])
})
test('Schlaf und Ruhepuls: Abweichung vom eigenen Schnitt erst ab 7 Tagen', () => {
  expect([430, 400, 300].map(sleepGrade)).toEqual([1, 2, 3])
  const days = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-03-0${i + 1}`, { restHr: 45, hrv: 60 }]))
  const cur = { '2026-03-10': { restHr: 51, hrv: 45 } }
  expect(healthNotes('2026-03-10', { ...days(7), ...cur }).map((n) => n.warn)).toEqual([true, true])
  expect(healthNotes('2026-03-10', { ...days(6), ...cur }).map((n) => n.warn)).toEqual([false, false])
})
test('Ablauf: Text und Dauer', () => {
  const l = [{ kind: 'warmup' as const, min: 15, zone: 2 }, { kind: 'work' as const, reps: 4, min: 8, zone: 4, restMin: 3 }]
  expect(l.map(stepText)).toEqual(['Einfahren/Einlaufen 15 min Z2', '4 × 8 min Z4, 3 min locker'])
  expect(stepsMin(l)).toBe(59)
  expect(stepsMin([{ kind: 'work', km: 1, zone: 5 }])).toBeUndefined()
})
test('Skifahren auf der Piste ist keine Skitour', () => {
  expect(normalize(run({ type: 'skitour', endurance: { sportType: 'AlpineSki' } })).type).toBe('piste')
  expect(normalize(run({ type: 'skitour', endurance: { sportType: 'BackcountrySki' } })).type).toBe('skitour')
})
test('Uhr und Handeintrag zusammen: von Hand hat Vorrang, leere Tage zählen nicht zum Schnitt', () => {
  const m = mergeHealth({ '2026-03-01': { sleepMin: 400, restHr: 45 }, '2026-03-02': { restHr: 47 } }, { '2026-03-01': { sleepMin: 450 }, '2026-03-03': {} })
  expect(m).toEqual({ '2026-03-01': { sleepMin: 450, restHr: 45 }, '2026-03-02': { restHr: 47 }, '2026-03-03': {} })
  expect(mean([])).toBeUndefined()
  expect(mean([{ value: 45 }, { value: 47 }])).toBe(46)
})
