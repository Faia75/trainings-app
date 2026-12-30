import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toEvent, toHealth, workoutText } from './intervals-workout.mjs'

test('Ablauf mit Wiederholungen: Leerzeilen um den Block, Pause als eigener Schritt', () => {
  const steps = [
    { kind: 'warmup', min: 15, zone: 2 },
    { kind: 'work', reps: 4, min: 8, zone: 4, restMin: 3 },
    { kind: 'work', reps: 6, km: 0.4, zone: 5, restMin: 1.5 },
    { kind: 'cooldown', min: 10, zone: 1 },
  ]
  assert.equal(
    workoutText(steps),
    '- 15m Z2 HR intensity=warmup\n\n4x\n- 8m Z4 HR\n- 3m Z1 HR intensity=recovery\n\n6x\n- 0.4km Z5 HR\n- 1m30s Z1 HR intensity=recovery\n\n- 10m Z1 HR intensity=cooldown',
  )
})

test('Nur Ausdauer mit Ablauf wird zu einem Termin', () => {
  const s = { id: 'x', date: '2027-01-12', type: 'run', title: 'Schwelle', steps: [{ kind: 'work', min: 20, zone: 4 }] }
  assert.deepEqual(toEvent(s), { category: 'WORKOUT', type: 'Run', name: 'Schwelle', start_date_local: '2027-01-12T00:00:00', description: '- 20m Z4 HR', external_id: 'ta-x' })
  assert.equal(toEvent({ ...s, steps: undefined }), undefined)
  assert.equal(toEvent({ ...s, steps: [{ kind: 'work', zone: 4 }] }), undefined)
  assert.equal(toEvent({ ...s, type: 'boulder' }), undefined)
})

test('Tageswerte: leere Felder fallen weg', () => {
  assert.deepEqual(toHealth({ id: '2027-01-12', sleepSecs: 25260, restingHR: 48, hrv: 61.4 }), { sleepMin: 421, restHr: 48, hrv: 61 })
  assert.deepEqual(toHealth({ sleepSecs: null, restingHR: 50 }), { restHr: 50 })
  assert.equal(toHealth({ sleepSecs: 0 }), undefined)
})
