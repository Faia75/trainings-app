import { expect, test } from 'vitest'
import { hasFailed } from '../src/lib/external'

test('Externe Daten: Fehler eines Dienstes', () => {
  const at = '2026-03-10T07:00:00Z'
  expect(hasFailed(null)).toBe(false)
  expect(hasFailed({ strava: { at, ok: true } })).toBe(false)
  expect(hasFailed({ strava: { at, ok: true }, garmin: { at, ok: false, error: 'weg' } })).toBe(true)
})
