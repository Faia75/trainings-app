import { expect, test } from 'vitest'
import { statusLine } from '../src/lib/external'

test('Externe Daten: eine Zeile über alle Dienste', () => {
  const at = new Date().toISOString()
  expect(statusLine(null)).toEqual({ text: 'Noch nie synchronisiert.', bad: false })
  expect(statusLine({ strava: { at, ok: true, okAt: at } }).text).toMatch(/^Zuletzt heute, \d\d:\d\d$/)
  expect(statusLine({ strava: { at, ok: true }, garmin: { at, ok: false, error: 'weg' } })).toEqual({ text: 'Fehler bei: Garmin', bad: true })
})
