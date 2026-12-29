import { expect, test } from 'vitest'
import { watchText } from '../src/lib/watch'

const now = new Date(2026, 2, 10, 12, 0).getTime()
const ago = (h: number) => new Date(now - h * 3600e3).toISOString()

test('Abgleich mit der Uhr: geklappt, Fehler, zu lange her', () => {
  expect(watchText({ at: ago(1), ok: true, planned: 1 }, now)).toEqual({ text: 'Abgeglichen heute 11:00. 1 Workout in den nächsten zwei Wochen.', bad: false })
  expect(watchText({ at: ago(1), ok: false, okAt: ago(16) }, now)).toEqual({ text: 'Fehler beim Abgleich, heute 11:00. Zuletzt geklappt: 9.3. 20:00.', bad: true })
  expect(watchText({ at: ago(1), ok: false }, now).text).toBe('Fehler beim Abgleich, heute 11:00.')
  expect(watchText({ at: ago(30), ok: true }, now)).toEqual({ text: 'Seit über einem Tag kein Abgleich mehr, zuletzt 9.3. 06:00.', bad: true })
})
