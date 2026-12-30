import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activityStats, hrHistogram, descent } from './activity-stats.mjs'

const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))

test('Pulsverteilung: Sekunden je Wert, ohne Pausen und Stillstand', () => {
  assert.equal(hrHistogram([0, 1, 2, 4, 500, 501], [100, 100, 102, 102, 90, 100], [true, true, true, true, true, false]), '100:1,0,3')
  assert.equal(hrHistogram([0, 1], [0, 0]), undefined)
})

test('Lauf: Bestzeiten, 20-Minuten-Puls und Entkopplung', () => {
  const n = 3601
  const s = {
    time: seq(n, (i) => i),
    distance: seq(n, (i) => i * 3),
    heartrate: seq(n, (i) => (i < 2100 ? 140 : 154)),
    moving: seq(n, () => true),
  }
  const r = activityStats(s, { type: 'run', distanceKm: 10.8, elevationM: 20 })
  assert.deepEqual(r.bestRun, { 1000: 333, 5000: 1667, 10000: 3333 })
  assert.equal(r.hr20, 154)
  assert.equal(r.drift, 9.1)
  assert.equal(activityStats(s, { type: 'run', distanceKm: 10.8, elevationM: 400 }).drift, undefined)
})

test('Keine Entkopplung, wenn die zweite Hälfte viel langsamer war', () => {
  const s = { time: seq(3601, (i) => i), distance: seq(3601, (i) => (i < 2100 ? i * 3 : 6300 + (i - 2100) * 2)), heartrate: seq(3601, () => 140) }
  assert.equal(activityStats(s, { type: 'run', distanceKm: 9 }).drift, undefined)
})

test('Ein GPS-Sprung gibt keine Bestzeit', () => {
  const s = { time: seq(601, (i) => i), distance: seq(601, (i) => i * 3 + (i > 300 ? 900 : 0)) }
  assert.ok(Math.abs(activityStats(s, { type: 'run' }).bestRun[1000] - 334) <= 1)
})

test('Holt das GPS einen Rückstand auf, zählt die Strecke voll', () => {
  // 4 m/s, zwischen 300 und 320 s bleibt das GPS fast stehen und springt dann auf die richtige Strecke
  const s = { time: seq(601, (i) => i), distance: seq(601, (i) => (i > 300 && i < 320 ? 1200 + (i - 300) : i * 4)) }
  assert.ok(Math.abs(activityStats(s, { type: 'run' }).bestRun[1000] - 250) <= 3)
})

test('Velo: Bestwerte nur mit Leistungsmesser, Pausen zählen als 0 Watt', () => {
  const s = { time: [...seq(301, (i) => i), ...seq(301, (i) => 600 + i)], watts: seq(602, () => 200) }
  assert.deepEqual(activityStats(s, { type: 'ride', deviceWatts: true }).bestW, { 5: 200, 60: 200, 300: 200 })
  assert.equal(activityStats(s, { type: 'ride', deviceWatts: false }).bestW, undefined)
})

test('Skitour: Aufstieg in 30 und 60 min, Bahnfahrten zählen nicht', () => {
  const time = seq(721, (i) => i * 10)
  const up = { time, altitude: time.map((t) => (Math.min(t, 5400) / 3600) * 500) }
  assert.deepEqual(activityStats(up, { type: 'skitour' }).bestClimb, { 1800: 250, 3600: 500 })
  const lift = { time, altitude: time.map((t) => Math.min(t, 600)) }
  assert.equal(activityStats(lift, { type: 'skitour' }).bestClimb, undefined)
})

test('Abfahrt: Summe der Höhenmeter hinunter, Messrauschen zählt nicht', () => {
  assert.equal(descent([1000, 1002, 999, 1001, 998]), 0)
  assert.equal(descent([...seq(101, (i) => 1000 + i * 10), ...seq(100, (i) => 1990 - i * 10)]), 1000)
  const time = seq(201, (i) => i * 10)
  const s = { time, altitude: time.map((t) => (t <= 1000 ? 1000 + t / 2 : 1500 - (t - 1000) / 2)) }
  assert.equal(activityStats(s, { type: 'skitour' }).downM, 500)
  assert.equal(activityStats(s, { type: 'ride' }).downM, undefined)
})
