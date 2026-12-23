import { expect, test } from 'vitest'
import { evaluateTests, resolveBlock } from '../src/lib/fingerProfile'
import { buildSteps } from '../src/lib/fingerSteps'
import { goalState, goalWork, inPhase, metricOf } from '../src/lib/goals'
import { holdOf, repHit } from '../src/lib/hold'
import { applyStep, blockKey, capLoad, latestLoads, progression } from '../src/lib/progression'
import { planWarnings } from '../src/lib/recovery'
import { acwr, enduranceIntensity, tindeqWork, zoneMinutes } from '../src/lib/stats'
import type { FingerBlock, Goal, Session } from '../src/lib/types'
import { block, cfg, run, session } from './data'

const rep = (b: FingerBlock, i: number, avgKg: number, durationSec = b.hangSec) => ({ block: 0, set: 0, rep: i, hand: i % 2 ? ('right' as const) : ('left' as const), peakKg: avgKg + 2, avgKg, durationSec, holdKg: avgKg, holdSec: Math.max(0, durationSec - 1) })
const done = (date: string, b: FingerBlock, avgKg: number, o: Partial<Session> = {}, sec?: number) =>
  session({ id: date, date, status: 'done', quality: 4, finger: { blocks: [b], results: Array.from({ length: b.reps }, (_, i) => rep(b, i, avgKg, sec)) }, ...o })

test('buildSteps: Pausen, Handwechsel und Sätze', () => {
  const s = buildSteps([block({ hand: 'each', reps: 2, sets: 2, setRestSec: 90, switchSec: 5 })])
  expect(s.filter((x) => x.kind === 'work')).toHaveLength(8)
  expect(s.filter((x) => x.kind === 'rest').map((x) => x.sec)).toEqual([5, 60, 5, 90, 5, 60, 5])
})
test('Ziellast richtet sich nach der schwächeren Hand', () => {
  expect(resolveBlock(block({ pct: 50 }), cfg.finger)).toMatchObject({ kgL: 20, kgR: 20, balanced: true })
  expect(resolveBlock(block({ pct: 50 }), { ...cfg.finger, balance: 'own' })).toMatchObject({ kgL: 20, kgR: 22 })
})
test('Testauswertung: MVC bester Peak, CF Schnitt der letzten 6', () => {
  const mvc = block({ test: 'mvc' })
  expect(evaluateTests([mvc], [0, 1, 2, 3].map((i) => rep(mvc, i, 30 + i)), '2026-03-10').map((t) => t.kg)).toEqual([34, 35])
  const cf = block({ test: 'cf', hand: 'left', reps: 24, hangSec: 7 })
  const r = Array.from({ length: 24 }, (_, i) => ({ ...rep(cf, 0, i < 18 ? 30 : 20, 7), rep: i }))
  expect(evaluateTests([cf], r, '2026-03-10')[0]).toMatchObject({ kg: 20, wPrime: 1260 })
})

test('Steigerung nur nach zwei sauberen Einheiten im Ziel', () => {
  const b = block()
  const plan = [session({ date: '2026-03-20' })]
  const factor = (all: Session[]) => progression(plan, all)[0].factor
  expect(factor([done('2026-03-01', b, 32)])).toBe(1)
  expect(factor([done('2026-03-01', b, 32), done('2026-03-05', b, 32)])).toBe(1.025)
  expect(factor([done('2026-03-01', b, 32), done('2026-03-05', b, 28)])).toBe(1)
  expect(factor([done('2026-03-01', b, 32), done('2026-03-05', b, 32, { quality: 2 })])).toBe(1)
  expect(factor([done('2026-03-01', b, 32), done('2026-03-05', b, 32, { quality: undefined })])).toBe(1)
  expect(factor([done('2026-03-01', b, 32), done('2026-03-05', b, 32, { pain: { finger: 3 } })])).toBe(0.975)
  expect(applyStep(b, new Map([[blockKey(b), 1.025]])).pct).toBe(82)
})
test('offener Griff steigt erst, wenn jeder Zug die volle Zeit gehalten ist', () => {
  const b = block({ grip: 'open hand', pct: 40 })
  const plan = [session({ finger: { blocks: [b] } })]
  const f = (sec: number) => progression(plan, [done('2026-03-01', b, 32, {}, sec), done('2026-03-05', b, 32, {}, sec)])[0].factor
  expect(f(8)).toBe(1)
  expect(f(10)).toBe(1.025)
})
test('Haltezeit ohne Anziehen: ein sauberer Zug zählt, auch wenn der Schnitt über alles tiefer liegt', () => {
  const b = block({ reps: 1, hand: 'left' })
  // 1 s Anziehen, dann 9 s bei 32 kg (10 Werte pro Sekunde)
  const curve = [...Array.from({ length: 10 }, (_, i) => i * 3.2), ...Array(90).fill(32)] as number[]
  expect(holdOf(curve, 32)).toMatchObject({ holdKg: 32 })
  const r = { block: 0, set: 0, rep: 0, hand: 'left' as const, peakKg: 32, avgKg: 30.4, durationSec: 10, curve }
  expect(repHit(r, b)).toBe(true)
  expect(repHit({ ...r, curve: curve.map((v) => v * 0.8) }, b)).toBe(false)
  expect(repHit({ ...r, curve: undefined }, b)).toBeUndefined()
})
test('ein Hebel pro Block: nach neuem Test bleibt der Prozentwert, sonst gilt die Obergrenze', () => {
  const b = block()
  const all = [done('2026-03-01', b, 32), done('2026-03-05', b, 32)]
  const plan = [session({ date: '2026-03-01' })]
  const test = { date: '2026-03-08', kind: 'mvc' as const, hand: 'left' as const, kg: 42 }
  expect(progression(plan, all, { ...cfg.finger, history: [test] })[0]).toMatchObject({ factor: 1, why: expect.stringContaining('neuer Test') })
  const high = block({ pct: 90 })
  expect(progression([session({ finger: { blocks: [high] } })], [done('2026-03-01', high, 36), done('2026-03-05', high, 36)])[0]).toMatchObject({ factor: 1, why: expect.stringContaining('Obergrenze') })
})
test('unterwegs gesenkte Last bleibt im nächsten Block gesenkt, Steigerungen bleiben', () => {
  const open = (pct: number) => block({ name: 'Open Hand', grip: 'open hand', pct })
  const ramp = (pct: number) => block({ name: `Open Hand einziehen · ${pct} %`, grip: 'open hand', pct })
  const latest = latestLoads([
    session({ date: '2026-03-08', finger: { blocks: [ramp(30), open(40), block({ pct: 88 })] } }),
    session({ date: '2026-03-01', finger: { blocks: [ramp(45), open(70), block({ pct: 85 })] } }),
  ])
  expect(capLoad(open(70), latest).pct).toBe(40)
  expect(capLoad(ramp(45), latest)).toMatchObject({ pct: 30, name: 'Open Hand einziehen · 30 %' })
  expect(capLoad(block({ pct: 85 }), latest).pct).toBe(85)
})
test('Tests und Aufwärmen werden nie gesteigert', () => {
  expect(progression([session({ finger: { blocks: [block({ name: 'Aufwärmen 1' }), block({ test: 'mvc' })] } })], [])).toEqual([])
})

test('Planungshinweise: 48 h, Test und Knie-Kraft nach harter Beinbelastung', () => {
  const w = planWarnings(
    [
      session({ id: '1', date: '2026-03-10' }),
      session({ id: '2', date: '2026-03-11' }),
      session({ id: '3', date: '2026-03-13', finger: { blocks: [block({ test: 'mvc' })] } }),
      session({ id: '4', date: '2026-03-16', intensity: 'easy' }),
      run({ id: '5', date: '2026-03-17', intensity: 'hard' }),
      session({ id: '6', date: '2026-03-18', section: 'health', type: 'rehab', title: 'Knie-Kraft', finger: undefined }),
    ],
    cfg,
  )
  expect([...w.keys()].sort()).toEqual(['2', '3', '6'])
})

test('Intensität nach Zeit in den Runden statt nach Durchschnittspuls', () => {
  const laps = [
    { sec: 1800, distM: 5000, avgHr: 135 },
    { sec: 900, distM: 3500, avgHr: 178 },
    { sec: 900, distM: 2500, avgHr: 130 },
  ]
  const s = run({ status: 'done', endurance: { avgHr: 144, movingTimeMin: 60, laps } })
  expect(zoneMinutes(s, cfg)).toMatchObject({ easy: 45, hard: 15, from: 'laps' })
  expect(enduranceIntensity(s, cfg)).toBe('hard')
  expect(enduranceIntensity(run({ endurance: { avgHr: 144, movingTimeMin: 60 } }), cfg)).toBe('easy')
})
test('Velo hat tiefere Grenzen', () => {
  expect(enduranceIntensity(run({ type: 'ride', endurance: { avgHr: 147, movingTimeMin: 60 } }), cfg)).toBe('moderate')
})
test('Belastung: keine Einordnung ohne genug bekannte Anstrengung', () => {
  const days = (rpe?: number) => Array.from({ length: 10 }, (_, i) => session({ id: `d${i}`, date: `2026-03-${String(i * 3 + 1).padStart(2, '0')}`, status: 'done', rpe }))
  expect(acwr(days(), '2026-03-28', () => true, cfg)).toMatchObject({ ready: false, known: 0, days: 28 })
  expect(acwr(days(6), '2026-03-28', () => true, cfg).ready).toBe(true)
})
test('Tindeq-Arbeit relativ zur Maximalkraft', () => {
  const b = block({ reps: 2 })
  const row = tindeqWork([done('2026-03-10', b, 32)], 1, '2026-03-12', cfg)[0]
  expect(row.left).toBeCloseTo(8)
  expect(row.right).toBeCloseTo((32 / 44) * 10)
})

test('Ziele: Messgrösse aus dem Text und Stand', () => {
  const g = (text: string): Goal => ({ id: '1', text, created: '2026-01-01' })
  expect(metricOf(g('7b am Tensionboard 40°'))).toEqual({ kind: 'board', grade: '7b', angle: 40 })
  expect(metricOf(g('200km Rennrad'))).toEqual({ kind: 'ride', km: 200 })
  expect(metricOf(g('einarmiger Klimmzug'))).toEqual({ kind: 'pullup' })
  expect(metricOf(g('mehr Spass'))).toBeUndefined()
  const runs = [run({ status: 'done', endurance: { distanceKm: 12 }, pain: { knee: 4 } }), run({ status: 'done', endurance: { distanceKm: 5 }, pain: { knee: 1, kneeNext: 2 } })]
  expect(goalState(g('10 km schmerzfrei laufen'), runs)?.pct).toBe(50)
})
test('Ziele: Einheiten der letzten und nächsten vier Wochen', () => {
  const g: Goal = { id: '1', text: '7b am Tensionboard', created: '2026-01-01' }
  const l = [
    session({ date: '2026-03-01', type: 'board', status: 'done', finger: undefined }),
    session({ date: '2026-01-01', type: 'board', status: 'done', finger: undefined }),
    session({ date: '2026-03-20' }),
  ]
  expect(goalWork(g, l, '2026-03-10')).toEqual([
    { label: 'Board', last: 1, next: 0 },
    { label: 'Finger und Campus', last: 0, next: 1 },
  ])
})
test('Phase über den Jahreswechsel', () => {
  const p = { id: 'w', name: 'Winter', from: 12, to: 2, focus: '' }
  expect([11, 12, 1, 2, 3].map((m) => inPhase(p, m))).toEqual([false, true, true, true, false])
})
