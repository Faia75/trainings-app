import { expect, test } from 'vitest'
import { formCurve, formState, openPlanned, weekLoads } from '../src/lib/form'
import { bests, efficiency, topHr20 } from '../src/lib/perf'
import { fingerDays } from '../src/lib/recovery'
import { enduranceIntensity, rpeOf, zoneMinutes } from '../src/lib/stats'
import { sumZones, zoneLimits, zoneOf, zoneRanges, zoneTimes, zonesFromThreshold } from '../src/lib/zones'
import type { EnduranceData, Session } from '../src/lib/types'
import { cfg, run, session } from './data'

const done = (date: string, e: EnduranceData = {}, o: Partial<Session> = {}) => run({ id: date + (o.type ?? ''), date, status: 'done', endurance: e, ...o })
/** n Minuten bei einem Puls als Sekundenverteilung. */
const at = (...p: [hr: number, min: number][]) => {
  const lo = Math.min(...p.map((x) => x[0]))
  const l = Array.from({ length: Math.max(...p.map((x) => x[0])) - lo + 1 }, (_, i) => (p.find((x) => x[0] === lo + i)?.[1] ?? 0) * 60)
  return `${lo}:${l.join(',')}`
}

test('Zonengrenzen: geschätzt, eigene Werte und alte Einstellungen ohne Z1/Z4', () => {
  expect(zoneLimits('run', cfg)).toEqual({ z1: 130, easy: 150, hard: 173, z4: 186 })
  expect(zoneLimits('ride', cfg)).toEqual({ z1: 123, easy: 143, hard: 166, z4: 179 })
  expect(zoneLimits('run', { ...cfg, hrZones: { foot: { easy: 145, hard: 170 } } })).toEqual({ z1: 125, easy: 145, hard: 170, z4: 183 })
  const l = zoneLimits('xcski', cfg)
  expect([130, 131, 150, 151, 172, 173, 186, 187].map((h) => zoneOf(h, l))).toEqual([0, 1, 1, 2, 2, 3, 3, 4])
  expect(zoneRanges(l)).toEqual(['bis 130', '131–150', '151–172', '173–186', 'ab 187'])
  expect(zonesFromThreshold(176)).toEqual({ z1: 120, easy: 146, hard: 167, z4: 185 })
})

test('Zeit pro Zone: Sekundenwerte vor Runden vor Durchschnitt', () => {
  const laps = [{ sec: 1800, distM: 5000, avgHr: 140 }, { sec: 1800, distM: 6000, avgHr: 175 }]
  const e = { movingTimeMin: 60, avgHr: 158, laps }
  expect(zoneTimes(done('2026-03-01', { ...e, hrSec: at([120, 10], [145, 40], [190, 10]) }), cfg)).toMatchObject({ min: [10, 40, 0, 0, 10], from: 'sec' })
  expect(zoneTimes(done('2026-03-01', e), cfg)).toMatchObject({ min: [0, 30, 0, 30, 0], from: 'laps' })
  expect(zoneTimes(done('2026-03-01', { movingTimeMin: 60, avgHr: 158 }), cfg)).toMatchObject({ min: [0, 0, 60, 0, 0], from: 'avg' })
  expect(zoneTimes(done('2026-03-01', { movingTimeMin: 60 }), cfg)).toMatchObject({ total: 0, missing: 60, from: 'none' })
  const sum = sumZones([done('2026-03-01', { hrSec: at([120, 30]) }), done('2026-03-02', { movingTimeMin: 30, avgHr: 158 }), done('2026-03-03', { movingTimeMin: 20 })], cfg)
  expect(sum).toEqual({ min: [30, 0, 30, 0, 0], total: 60, missing: 20, exact: 0.5 })
})

test('Intensität und Anstrengung aus den Zonen', () => {
  const s = done('2026-03-01', { hrSec: at([145, 45], [175, 15]) })
  expect(zoneMinutes(s, cfg)).toMatchObject({ easy: 45, hard: 15 })
  expect(enduranceIntensity(s, cfg)).toBe('hard')
  expect(rpeOf(s, cfg)).toEqual({ rpe: 4.5, from: 'hr' })
  // Lange Tour mit ein paar Rampen bleibt locker
  expect(enduranceIntensity(done('2026-03-01', { hrSec: at([140, 240], [175, 12]) }), cfg)).toBe('easy')
})

test('Trainingsstand: Ermüdung reagiert schneller als Fitness, Plan geht in die Vorschau ein', () => {
  const hour = (date: string, o: Partial<Session> = {}) => done(date, { hrSec: at([180, 60]) }, o)
  const list = Array.from({ length: 20 }, (_, i) => hour(`2026-03-${String(i + 1).padStart(2, '0')}`))
  const c = formCurve(list, cfg, '2026-03-01', '2026-03-20', 14)
  const now = c.find((d) => d.date === '2026-03-20')!
  expect(c).toHaveLength(34)
  expect(now.fatigue).toBeGreaterThan(now.fitness)
  expect(formState(now)).toBe('deep')
  const end = c[c.length - 1]
  expect(end.planned).toBe(true)
  expect(end.form).toBeGreaterThan(0)
  const plan = run({ id: 'p', date: '2026-03-22', intensity: 'hard' })
  expect(formCurve([...list, plan], cfg, '2026-03-01', '2026-03-20', 14).at(-1)!.fitness).toBeGreaterThan(end.fitness)
})

test('Last pro Woche: heute Erledigtes zählt nicht zusätzlich als geplant', () => {
  const rideDone = done('2026-03-11', { hrSec: at([170, 60]) }, { type: 'ride' })
  const all = [
    ...['2026-02-10', '2026-02-17', '2026-02-24', '2026-03-03'].map((d) => done(d, { hrSec: at([180, 60]) })),
    rideDone,
    run({ id: 'p1', date: '2026-03-11', type: 'ride', planId: 'b1' }),
    run({ id: 'p2', date: '2026-03-18' }),
  ]
  expect(openPlanned(all, '2026-03-11').map((s) => s.id)).toEqual(['p2'])
  const w = weekLoads(all, cfg, '2026-03-11', 1, 1)
  expect(w.map((x) => x.week)).toEqual(['2026-03-02', '2026-03-09', '2026-03-16'])
  expect(w[1]).toMatchObject({ planned: 0, usual: 100 })
  expect(w[1].done).toBeCloseTo(100)
  expect(w[2].done).toBe(0)
  expect(w[2].planned).toBeGreaterThan(0)
  expect(w[2].usual).toBeCloseTo(100)
})

test('Effizienz: nur gleichmässige flache Läufe, umgerechnet auf den Bezugspuls', () => {
  const e = { distanceKm: 10, movingTimeMin: 60, avgHr: 150, elevationM: 50 }
  const r = efficiency([done('2026-03-01', e), done('2026-03-02', { ...e, avgHr: 135 }), done('2026-03-03', { ...e, elevationM: 300 }), done('2026-03-04', e, { title: '6 x 1000' }), done('2026-03-05', { ...e, avgHr: 172 })], 'run', cfg)
  expect(r.ref).toBe(150)
  expect(r.points.map((p) => p.value)).toEqual([360, 324])
  const w = { movingTimeMin: 90, avgHr: 143, avgWatts: 200 }
  expect(efficiency([done('2026-03-01', w, { type: 'ride' }), done('2026-03-02', { ...w, deviceWatts: true }, { type: 'ride' })], 'ride', cfg).points).toHaveLength(1)
})

test('Bestwerte: Zeiten klein, Watt gross, nur im Zeitraum', () => {
  const l = [done('2026-01-01', { bestRun: { 1000: 200 } }), done('2026-03-01', { bestRun: { 1000: 230 } }), done('2026-03-02', { bestRun: { 1000: 220 } })]
  expect(bests(l, 'bestRun', '2026-02-01').get(1000)?.value).toBe(220)
  const r = [done('2026-03-01', { bestW: { 300: 280 }, hr20: 170 }, { type: 'ride' }), done('2026-03-02', { bestW: { 300: 300 }, hr20: 165 }, { type: 'ride' })]
  expect(bests(r, 'bestW', '2026-02-01').get(300)?.value).toBe(300)
  expect(topHr20(r, true)?.endurance?.hr20).toBe(170)
  expect(topHr20(r, false)).toBeUndefined()
})

test('Fingertage: harte Tage und fehlende Ruhetage', () => {
  const f = (date: string, o: Partial<Session> = {}) => session({ id: date, date, status: 'done', ...o })
  const r = fingerDays([f('2026-03-02'), f('2026-03-03', { type: 'board' }), f('2026-03-05', { type: 'boulder', rpe: 5, intensity: undefined }), f('2026-03-10')], 2, '2026-03-11')
  expect(r).toMatchObject({ recent: 3, tight: 1, rows: [{ hard: 2, light: 1 }, { hard: 1, light: 0 }] })
})
