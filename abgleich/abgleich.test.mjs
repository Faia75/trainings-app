import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = (n) => fileURLToPath(new URL(n, import.meta.url))
/** Erfundenes Daten-Repo in einem leeren Ordner. */
function repo(sessions) {
  const cwd = mkdtempSync(join(tmpdir(), 'abgleich-'))
  for (const d of ['sessions', 'strava']) mkdirSync(join(cwd, d))
  writeFileSync(join(cwd, 'sessions/2026-12.json'), JSON.stringify(sessions))
  return cwd
}
const run = (cwd, args, env = {}) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, ...env } })
const done = (o) => ({ id: 'x', date: '2026-12-15', section: 'climbing', type: 'strength', status: 'done', title: 'Kraft', durationMin: 60, rpe: 7, quality: 4, location: 'Halle', notes: 'Plantext', comment: 'Knie zwickt', exercises: [{ name: 'Klimmzüge', sets: 3, reps: 5, pain: 2 }], ...o })

test('Strava bekommt keine privaten Angaben, die Notiz nur auf Wunsch', () => {
  const text = (o) => run(repo([done(o)]), [script('strava-push.mjs')], { DRY_RUN: '1' }).stdout
  const std = text({})
  assert.match(std, /Klimmzüge 3×5/)
  for (const x of ['Knie zwickt', 'Plantext', 'RPE', 'Halle', '★']) assert.ok(!std.includes(x), x)
  const shared = text({ stravaNote: true })
  assert.match(shared, /Knie zwickt/)
  assert.ok(!shared.includes('Plantext'))
})

test('Status: nicht eingerichtet hinterlässt nichts, ein Fehler steht drin und fällt beim Prüfen auf', () => {
  const cwd = repo([])
  const file = join(cwd, 'sync-status.json')
  assert.equal(run(cwd, [script('abgleich.mjs'), 'kalender']).status, 0)
  assert.equal(existsSync(file), false)
  // Unbrauchbarer Schlüssel: scheitert, bevor das Netz gebraucht wird
  assert.equal(run(cwd, [script('abgleich.mjs'), 'kalender'], { GOOGLE_SA_KEY: '{}', GCAL_ID: 'x' }).status, 0)
  const s = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(s.kalender.ok, false)
  assert.ok(s.kalender.error)
  assert.equal(run(cwd, [script('abgleich.mjs'), 'pruefen']).status, 1)
})
