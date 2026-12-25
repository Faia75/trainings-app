import { expect, test } from 'vitest'
import { FRESH, cardioAt, endOf, fatigueAt, fingerZoneSec, hoursToFresh, impulses, learnFeel, periodLoad, personalLimits, sessionMuscles, sessionRegions, setsByRegion, systemValue, withFeel } from '../src/lib/bodyLoad'
import { addDays } from '../src/lib/dates'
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

/** Alle `every` Tage dieselbe Einheit, `days` Tage lang bis zum 1.12.2026. */
const series = (make: (o: object) => ReturnType<typeof session>, days: number, every: number, o: object = {}) =>
  Array.from({ length: Math.floor(days / every) + 1 }, (_, i) => make({ id: `s${i}`, status: 'done', date: addDays('2026-12-01', -i * every), ...o }))
const T = '2026-12-01'

test('persönliche Grenze: unter 12 Wochen Daten gilt der Richtwert', () => {
  expect(personalLimits(series(session, 80, 2), cfg, T).finger).toMatchObject({ full: 100, own: 0 })
  expect(personalLimits([], cfg, T).legs).toMatchObject({ full: 180, own: 0 })
})

test('persönliche Grenze: mehr Training hebt sie, eine Pause senkt sie, beides begrenzt', () => {
  const hard = { intensity: 'hard' }
  const little = personalLimits(series(run, 300, 7, hard), cfg, T).cardio.full
  const much = personalLimits(series(run, 300, 2, hard), cfg, T).cardio.full
  expect(much).toBeGreaterThan(little)
  expect(personalLimits(series(run, 300, 1, { ...hard, durationMin: 300 }), cfg, T).cardio.full).toBeCloseTo(270)
  const paused = series(run, 300, 2, hard)
  expect(personalLimits(paused, cfg, addDays(T, 28)).cardio.full).toBeLessThan(much)
  expect(personalLimits(paused, cfg, addDays(T, 365)).cardio.full).toBeCloseTo(162)
})

test('persönliche Grenze: Finger steigen langsamer als der Rücken und höchstens auf 130', () => {
  // Lange wenig, die letzten 6 Wochen mehr, beides innerhalb des Spielraums
  const old = series(session, 300, 4, { type: 'board' }).filter((s) => s.date < addDays(T, -42))
  const l = personalLimits([...old, ...series(session, 41, 2, { type: 'board' })], cfg, T)
  const before = personalLimits(old, cfg, addDays(T, -43))
  expect(l.finger.rel).toBeGreaterThan(before.finger.rel)
  expect(l.finger.full / before.finger.full).toBeLessThan(l.pull.full / before.pull.full)
  expect(personalLimits(series(session, 300, 1, { type: 'board', durationMin: 240 }), cfg, T).finger.full).toBe(130)
})

test('persönliche Grenze: importierte Klettereinheiten starten die Frist nicht', () => {
  const imported = series(session, 300, 7, { type: 'boulder', source: 'strava' })
  expect(personalLimits([...imported, session({ status: 'done', date: '2026-11-20' })], cfg, T).finger).toMatchObject({ own: 0, since: '2026-11-20' })
})

test('gleiche Einheit ermüdet bei höherer Grenze weniger', () => {
  const list = series(run, 300, 1, { intensity: 'hard', durationMin: 120 })
  const now = endOf(list[0])
  const limits = personalLimits(list, cfg, T)
  const f = (l?: typeof limits) => systemValue(fatigueAt(impulses([list[0]], cfg, now, [], l), now), 'legs')
  expect(limits.legs.rel).toBeGreaterThan(1)
  expect(f(limits)).toBeCloseTo((f() * 100) / limits.legs.full)
})

test('Tages-Check: Gefühl stellt die Grenze schrittweise um, Finger bleiben', () => {
  const list = series(run, 60, 1, { intensity: 'hard', durationMin: 120, time: '10:00' })
  const now = new Date(2026, 11, 1, 20).getTime()
  const limits = personalLimits(list, cfg, T)
  const checks = (n: number, c: object) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(T, -i), { tiredAt: '13:00', ...c }]))
  const learn = (n: number, c: object) => learnFeel(list, cfg, checks(n, c), limits, now)
  expect(learn(0, {})).toEqual({ factor: 1, checks: 0 })
  const one = learn(1, { tired: 1 }).factor
  expect(one).toBeGreaterThan(1)
  expect(one).toBeLessThan(1.2)
  expect(learn(5, { tired: 1 }).factor).toBeGreaterThan(one)
  expect(learn(60, { tired: 1 }).factor).toBe(1.6)
  const l = withFeel(limits, learn(5, { tired: 1 }))
  expect(l.finger.full).toBe(limits.finger.full)
  expect(l.legs.full).toBeGreaterThan(limits.legs.full)
})

test('Tages-Check: «sehr müde» macht strenger, ausser ohne Training oder nach schlechtem Schlaf', () => {
  const list = [run({ status: 'done', date: T, time: '10:00', intensity: 'hard' })]
  const now = new Date(2026, 11, 1, 20).getTime()
  const limits = personalLimits(list, cfg, T)
  const f = (c: object, s = list) => learnFeel(s, cfg, { [T]: { tired: 3, tiredAt: '13:00', ...c } }, limits, now).factor
  expect(f({})).toBeLessThan(1)
  expect(f({ sleep: 3 })).toBe(1)
  expect(f({}, [])).toBe(1)
  // Ohne Uhrzeit gilt der Morgen: das Training danach zählt noch nicht
  expect(f({ tiredAt: undefined })).toBe(1)
})

test('Muskelbild: Sportart geschätzt, Übungen nach Haupt- und Hilfsmuskeln, nur Abgehaktes', () => {
  const lauf = sessionMuscles(run({ status: 'done' }))
  expect(lauf).toMatchObject({ estimated: true, main: ['calf', 'quad', 'hamstring', 'glutes'], side: ['shin', 'hip-flexor'] })
  const kraft = sessionMuscles(
    session({
      type: 'strength',
      status: 'done',
      finger: undefined,
      exercises: [
        { name: 'Klimmzug mit Gewicht', sets: 4, reps: 5, done: true },
        { name: 'Bankdrücken', sets: 4, reps: 6 },
        { name: 'Taube', durationSec: 60, done: true },
        { name: 'Gym', done: true },
      ],
    }),
  )
  expect(kraft.estimated).toBe(false)
  expect(kraft.main).toEqual(['lats', 'biceps'])
  expect(kraft.side).toContain('forearm-flex')
  expect([...kraft.main, ...kraft.side]).not.toContain('chest')
  expect(kraft.stretch).toContain('glutes')
  expect(kraft.unknown).toEqual(['Gym'])
})

test('Muskelbild: Rudern über den Strava-Namen, unbekannter Sport bleibt leer', () => {
  const other = (sportType: string) => sessionMuscles(run({ type: 'other', status: 'done', endurance: { sportType } }))
  expect(other('Rowing').main).toContain('lats')
  expect(other('Yoga')).toMatchObject({ main: [], side: [], unknown: [] })
})
