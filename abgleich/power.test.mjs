import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toEvent, workoutText } from './intervals-workout.mjs'
import { ftpOn } from './power.mjs'

const intervals = [
  { kind: 'warmup', min: 10, zone: 2, pct: [50, 75], ramp: true },
  { kind: 'work', reps: 3, min: 8, zone: 4, pct: [90, 95], rpm: [85, 95], restMin: 4, restPct: [50, 55] },
  { kind: 'cooldown', min: 5, zone: 1, pct: [50, 50] },
]

test('Rad mit FTP: Bereich, Rampe, Trittfrequenz und Pause in Prozent', () => {
  assert.equal(
    workoutText(intervals, { ftp: 200 }),
    '- 10m ramp 50%-75% intensity=warmup\n\n3x\n- 8m 90-95% 85-95rpm\n- 4m 50-55% intensity=recovery\n\n- 5m 50% intensity=cooldown',
  )
})

test('Ohne FTP gilt überall die Pulszone', () => {
  assert.equal(workoutText(intervals, {}), '- 10m Z2 HR intensity=warmup\n\n3x\n- 8m Z4 HR 85-95rpm\n- 4m Z1 HR intensity=recovery\n\n- 5m Z1 HR intensity=cooldown')
})

test('Pause ohne eigene Leistung und unbrauchbare Angaben fallen auf die Pulszone zurück', () => {
  assert.equal(workoutText([{ kind: 'work', reps: 2, min: 5, zone: 4, pct: [100, 105], restMin: 2 }], { ftp: 200 }), '2x\n- 5m 100-105%\n- 2m Z1 HR intensity=recovery')
  assert.equal(workoutText([{ kind: 'work', min: 5, zone: 4, pct: [90] }], { ftp: 200 }), '- 5m Z4 HR')
})

test('Stufentest: feste Watt, jede Wiederholung einzeln, auch ohne FTP', () => {
  assert.equal(workoutText([{ kind: 'work', reps: 3, min: 1, zone: 4, watts: 100, addWatts: 20 }], {}), '- 1m 100w\n- 1m 120w\n- 1m 140w')
  assert.equal(workoutText([{ kind: 'work', reps: 2, min: 1, zone: 4, watts: 100, addWatts: 20, restMin: 1, restPct: [40, 40] }], { ftp: 200 }), '- 1m 100w\n- 1m 40% intensity=recovery\n- 1m 120w\n- 1m 40% intensity=recovery')
  assert.equal(workoutText([{ kind: 'work', reps: 3, min: 5, zone: 3, watts: 150 }], {}), '3x\n- 5m 150w')
})

test('Andere Sportarten bleiben bei der Pulszone', () => {
  const s = { id: 'x', date: '2027-01-12', title: 'Test', steps: [{ kind: 'work', min: 8, zone: 4, pct: [90, 95], rpm: [85, 95], watts: 200 }] }
  for (const type of ['run', 'xcski', 'skitour', 'hike']) assert.equal(toEvent({ ...s, type }, 200).description, '- 8m Z4 HR')
  assert.equal(toEvent({ ...s, type: 'ride' }, 200).description, '- 8m 200w 85-95rpm')
})

test('FTP: jüngster Eintrag bis zum Datum', () => {
  const l = [{ date: '2027-02-01', watts: 210 }, { date: '2027-01-01', watts: 200 }]
  assert.equal(ftpOn(l, '2026-12-31'), undefined)
  assert.equal(ftpOn(l, '2027-01-15'), 200)
  assert.equal(ftpOn(l, '2027-02-01'), 210)
  assert.equal(ftpOn(undefined, '2027-02-01'), undefined)
})
