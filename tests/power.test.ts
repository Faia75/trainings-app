import { expect, test } from 'vitest'
import { cleanSteps, ftpOn } from '../src/lib/power'
import { rideOf, stepsMin, stepText } from '../src/lib/steps'
import type { WorkoutStep } from '../src/lib/types'
import { cfg, run } from './data'

const work: WorkoutStep = { kind: 'work', reps: 3, min: 8, zone: 4, pct: [90, 95], rpm: [85, 95], restMin: 4, restPct: [50, 55] }

test('Watt neben Prozent, ohne FTP die Pulszone', () => {
  expect(stepText(work, { ftp: 200 })).toBe('3 × 8 min 180–190 W (90–95 %), 85–95 U/min, 4 min 100–110 W (50–55 %)')
  expect(stepText(work, {})).toBe('3 × 8 min Z4, 85–95 U/min, 4 min locker')
  expect(stepText(work)).toBe('3 × 8 min Z4, 4 min locker')
  expect(stepText({ kind: 'warmup', min: 10, zone: 2, pct: [50, 75], ramp: true }, { ftp: 200 })).toBe('Einfahren/Einlaufen 10 min Rampe 100 → 150 W (50 → 75 %)')
})

test('Stufentest mit festen Watt', () => {
  const s: WorkoutStep = { kind: 'work', reps: 21, min: 1, zone: 4, watts: 100, addWatts: 20 }
  expect(stepText(s, {})).toBe('21 × 1 min 100 → 500 W (+20 W)')
  expect(stepsMin([s])).toBe(21)
})

test('Nur Rad bekommt Watt, vergangene Einheiten die FTP von damals', () => {
  const c = { ...cfg, ftp: [{ date: '2026-01-01', watts: 200 }, { date: '2026-04-01', watts: 210 }] }
  expect(rideOf(run(), c)).toBeUndefined()
  expect(rideOf(run({ type: 'ride' }), c)).toEqual({ ftp: 200 })
  expect(ftpOn(c.ftp, '2025-12-31')).toBeUndefined()
  expect(ftpOn(c.ftp, '2026-04-01')).toBe(210)
})

test('Formular: halb ausgefüllte Felder aufräumen', () => {
  expect(cleanSteps([{ kind: 'work', min: 5, zone: 3, pct: [90, 0], rpm: [0, 90], ramp: undefined, addWatts: 20 }])).toEqual([{ kind: 'work', min: 5, zone: 3, pct: [90, 90] }])
  expect(cleanSteps([{ kind: 'work', min: 5, zone: 3 }])).toEqual([{ kind: 'work', min: 5, zone: 3 }])
})
