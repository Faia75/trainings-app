import assert from 'node:assert/strict'
import { test } from 'node:test'
import { syncWorkouts } from './intervals-push.mjs'

const today = '2027-01-10'
const ride = (id, date, o = {}) => ({ id, date, type: 'ride', status: 'planned', title: id, steps: [{ kind: 'work', min: 20, zone: 4 }], ...o })

/** Kalender von intervals.icu im Speicher. broken: Methode und Pfad, die mit 500 antworten. */
function calendar() {
  const events = new Map()
  const log = []
  let n = 0
  const cal = {
    events,
    log,
    broken: () => false,
    dates: () => [...events.values()].map((e) => `${e.external_id} ${e.start_date_local.slice(0, 10)}`).sort(),
    api: async (method, path, body) => {
      if (method !== 'GET') log.push(method)
      if (cal.broken(method, body)) return new Response('kaputt', { status: 500 })
      const id = Number(/^\/events\/(\d+)$/.exec(path)?.[1])
      if (method === 'POST') {
        events.set(++n, { ...body, id: n })
        return Response.json(events.get(n))
      }
      // Wie das Original: paired_activity_id steht nur in der Liste, nicht im einzelnen Termin
      if (!id) return Response.json([...events.values()])
      assert.notEqual(method, 'GET')
      if (!events.has(id)) return new Response('', { status: 404 })
      if (method === 'PUT') events.set(id, { ...events.get(id), ...body })
      const e = events.get(id)
      if (method === 'DELETE') events.delete(id)
      return Response.json(e)
    },
  }
  return cal
}
const run = (cal, pushed, sessions, day = today) => syncWorkouts({ api: cal.api, sessions, pushed, today: day, store: () => {} })

test('Zweiter Lauf ändert nichts, Verschieben ändert denselben Termin', async () => {
  const cal = calendar()
  const pushed = {}
  assert.deepEqual(await run(cal, pushed, [ride('a', '2027-01-12'), ride('b', '2027-01-30')]), { planned: 1, changed: 1, errors: [] })
  assert.equal((await run(cal, pushed, [ride('a', '2027-01-12')])).changed, 0)
  await run(cal, pushed, [ride('a', '2027-01-15')])
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-15'])
  assert.deepEqual(cal.log, ['POST', 'PUT'])
})

test('Verlorenes intervals-pushed.json erzeugt keine Doppel', async () => {
  const cal = calendar()
  await run(cal, {}, [ride('a', '2027-01-12')])
  const pushed = {}
  await run(cal, pushed, [ride('a', '2027-01-13')])
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-13'])
  assert.equal(pushed.a.eventId, 1)
})

test('Abgesagt, gelöscht, weit verschoben oder ohne Ablauf: der Termin verschwindet', async () => {
  const cal = calendar()
  const pushed = {}
  const ids = ['a', 'b', 'c', 'd']
  await run(cal, pushed, ids.map((id) => ride(id, '2027-01-12')))
  await run(cal, pushed, [ride('a', '2027-01-12', { status: 'skipped' }), ride('c', '2027-02-20'), ride('d', '2027-01-12', { steps: undefined })])
  assert.deepEqual(cal.dates(), [])
  assert.deepEqual(pushed, {})
})

test('Erledigtes und Verpasstes bleibt stehen, Verpasstes lässt sich noch verschieben', async () => {
  const cal = calendar()
  const pushed = {}
  await run(cal, pushed, [ride('a', '2027-01-10'), ride('b', '2027-01-10')])
  const done = ride('a', '2027-01-10', { status: 'done' })
  assert.equal((await run(cal, pushed, [done, ride('b', '2027-01-10')], '2027-01-12')).changed, 0)
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-10', 'ta-b 2027-01-10'])
  await run(cal, pushed, [done, ride('b', '2027-01-14')], '2027-01-12')
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-10', 'ta-b 2027-01-14'])
})

test('Vorgezogen und erledigt: der Termin wandert mit', async () => {
  const cal = calendar()
  const pushed = {}
  await run(cal, pushed, [ride('a', '2027-01-12')])
  await run(cal, pushed, [ride('a', '2027-01-10', { status: 'done' })])
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-10'])
})

test('Gelöschte Einheit, deren Training aufgezeichnet ist: der Termin bleibt', async () => {
  const cal = calendar()
  const pushed = {}
  await run(cal, pushed, [ride('a', '2027-01-10')])
  cal.events.get(1).paired_activity_id = 'i99'
  await run(cal, pushed, [])
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-10'])
  assert.deepEqual(pushed, {})
})

test('Ein Fehler hält die anderen nicht auf und wird beim nächsten Lauf nachgeholt', async () => {
  const cal = calendar()
  const pushed = {}
  const plan = [ride('a', '2027-01-12'), ride('b', '2027-01-13')]
  cal.broken = (m, body) => m === 'POST' && body.name === 'a'
  const r = await run(cal, pushed, plan)
  assert.deepEqual(r.errors, ['Workout a: 500 kaputt'])
  assert.deepEqual(cal.dates(), ['ta-b 2027-01-13'])
  cal.broken = (m) => m === 'DELETE'
  await run(cal, pushed, [plan[0]])
  assert.ok(pushed.b, 'Löschen fehlgeschlagen: Termin bleibt bekannt')
  cal.broken = () => false
  await run(cal, pushed, [plan[0]])
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-12'])
})

test('Alte Termine werden nach vier Wochen vergessen', async () => {
  const cal = calendar()
  const pushed = {}
  await run(cal, pushed, [ride('a', '2027-01-10')])
  await run(cal, pushed, [ride('a', '2027-01-10')], '2027-02-20')
  assert.deepEqual(pushed, {})
  assert.deepEqual(cal.dates(), ['ta-a 2027-01-10'])
})

test('Neue FTP: nur Prozent-Einheiten gehen nochmals hinaus, ohne FTP mit Pulszone', async () => {
  const cal = calendar()
  const pushed = {}
  const list = [ride('p', '2027-01-12', { steps: [{ kind: 'work', min: 8, zone: 4, pct: [90, 95] }] }), ride('z', '2027-01-13')]
  const go = (ftp) => syncWorkouts({ api: cal.api, sessions: list, pushed, today, store: () => {}, ftp })
  const text = () => [...cal.events.values()].find((e) => e.external_id === 'ta-p').description
  assert.equal((await go(200)).changed, 2)
  assert.equal(text(), '- 8m 90-95%')
  assert.equal((await go(200)).changed, 0)
  assert.equal((await go(210)).changed, 1)
  assert.equal((await go(undefined)).changed, 1)
  assert.equal(text(), '- 8m Z4 HR')
  assert.equal(cal.events.size, 2)
})
