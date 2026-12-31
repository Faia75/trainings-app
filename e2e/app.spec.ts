import { expect, test, type Page } from '@playwright/test'
import { fakeGithub } from './fake-github'

const DAY = '2026-03-10' // Dienstag
const MONTH = `sessions/${DAY.slice(0, 7)}.json`
const block = (o: object) => ({ name: 'Leicht', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 3, restSec: 3, reps: 2, sets: 1, setRestSec: 0, pct: 40, pctOf: 'mvc', ...o })
const plan = [
  { id: 'max', date: DAY, section: 'climbing', type: 'finger', status: 'planned', title: 'Finger Max', durationMin: 60, intensity: 'hard', finger: { warmup: 'warmup-finger', blocks: [block({ name: 'Max Pulls', pct: 85, reps: 10 })] } },
  { id: 'kurz', date: DAY, section: 'climbing', type: 'finger', status: 'planned', title: 'Finger kurz', durationMin: 45, intensity: 'easy', finger: { warmup: 'warmup-finger', blocks: [block({})] } },
  { id: 'lauf', date: DAY, section: 'endurance', type: 'run', status: 'planned', title: 'Dauerlauf', durationMin: 40 },
]
const config = { hrEasyMax: 150, finger: { mvcL: 40, mvcR: 42 }, goals: [] as unknown[] }
type S = { id: string; status: string; date: string; durationMin: number; rpe?: number; pain?: object; finger?: { warmup?: string; curves?: boolean; results?: { curve?: number[] }[] } }

const setup = async (page: Page) => {
  await page.clock.install({ time: new Date(`${DAY}T08:00:00+01:00`) })
  return fakeGithub(page, { 'config.json': config, [MONTH]: plan })
}
const saved = (gh: Awaited<ReturnType<typeof setup>>, id: string) => (gh.get<S[]>(MONTH) ?? []).find((s) => s.id === id)

/** Seltene Tasten der Timer liegen unter «Mehr». */
const more = async (page: Page, name: string | RegExp) => {
  await page.getByRole('button', { name: 'Mehr', exact: true }).click()
  await page.getByRole('button', { name }).click()
}
const onward = (page: Page) => page.getByRole('button', { name: 'Weiter', exact: true })

test('Tindeq-Einheit starten und speichern: echte Dauer, RPE, Schmerz, Kurven in eigener Datei', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/train/kurz')
  await page.getByRole('button', { name: 'Progressor verbinden' }).click()
  await page.getByRole('button', { name: '▶ Start' }).click()
  await page.clock.runFor(20_000)
  await expect(page.getByText('Wie sauber war die Ausführung?')).toBeVisible()
  await page.getByRole('button', { name: /^★★★★ Sauber|★★★★Sauber/ }).click()
  await page.getByRole('group', { name: 'Anstrengung' }).getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('group', { name: 'Schmerz Finger' }).getByRole('button', { name: '1', exact: true }).click()
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => saved(gh, 'kurz')?.status).toBe('done')
  const s = saved(gh, 'kurz')!
  expect(s).toMatchObject({ durationMin: 1, rpe: 4, quality: 4, pain: { finger: 1 }, finger: { warmup: 'warmup-finger', curves: true } })
  expect(s.finger!.results!.length).toBe(2)
  expect(s.finger!.results!.every((r) => !r.curve)).toBe(true)
  await expect.poll(() => Object.keys(gh.get<object>('curves/kurz.json') ?? {}).length).toBe(2)
  await expect(page.locator('svg.curve')).toHaveCount(2)
})

test('abgelaufenes Token: Änderung bleibt erhalten und geht nach dem Erneuern hoch', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/s/lauf')
  await expect(page.getByRole('heading', { name: 'Dauerlauf' })).toBeVisible()
  gh.mode = '401'
  await page.getByRole('button', { name: 'Als erledigt markieren' }).click()
  await expect(page.getByText('Token ist abgelaufen')).toBeVisible()
  await page.reload()
  await expect(page.locator('.detail-head')).toContainText('Erledigt')
  expect(saved(gh, 'lauf')?.status).toBe('planned')
  gh.mode = 'ok'
  await page.reload()
  await expect.poll(() => saved(gh, 'lauf')?.status).toBe('done')
  await expect(page.getByText('Token ist abgelaufen')).toBeHidden()
})

test('Einstellungen: fremde Änderungen bleiben erhalten, auch wenn offline geändert wurde', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/einstellungen/ausdauer')
  const input = page.getByLabel('Z2 bis').first()
  await expect(input).toHaveValue('150')
  gh.mode = 'offline'
  await input.fill('145')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Gespeichert.')).toBeVisible()
  gh.set('config.json', { ...config, finger: { mvcL: 99, mvcR: 42 } })
  gh.mode = 'ok'
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => gh.get<typeof config>('config.json').hrEasyMax).toBe(145)
  expect(gh.get<typeof config>('config.json').finger.mvcL).toBe(99)
})

test('voller Gerätespeicher macht die App nicht leer', async ({ page }) => {
  await setup(page)
  await page.addInitScript(() => {
    for (let i = 0, n = 1e6; n >= 1; ) {
      try {
        localStorage.setItem(`voll${i++}`, 'x'.repeat(n))
      } catch {
        n = Math.floor(n / 2)
      }
    }
  })
  await page.goto('/#/heute')
  await expect(page.getByText('Finger Max')).toBeVisible()
  await page.goto('/#/klettern/uebersicht')
  await expect(page.getByText('Belastung Klettern')).toBeVisible()
})

test('zurück im Vordergrund: nach 5 Minuten werden neue Pläne geholt', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/heute')
  await expect(page.getByText('Finger Max')).toBeVisible()
  gh.set(MONTH, [...plan, { ...plan[2], id: 'neu', title: 'Neu geplant' }])
  await page.clock.fastForward('06:00')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Neu geplant')).toBeVisible()
})

test('Heute: Fingerschmerz macht aus Max eine leichte Einheit, Knie stoppt den Lauf, Rückgängig stellt her', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/heute')
  for (const n of ['Finger', 'Knie']) await page.getByRole('group', { name: n }).getByRole('button', { name: 'anders' }).click()
  await page.getByRole('group', { name: 'Finger' }).getByRole('button', { name: '3', exact: true }).click()
  await page.getByRole('group', { name: 'Knie' }).getByRole('button', { name: '4', exact: true }).click()
  await expect(page.getByText('Statt Max nur leicht (C)')).toBeVisible()
  await expect(page.getByText('Heute nicht laufen')).toBeVisible()
  await page.locator('.today-card', { hasText: 'Finger Max' }).getByRole('button', { name: 'Übernehmen' }).click()
  await expect.poll(() => saved(gh, 'max')).toMatchObject({ intensity: 'easy', status: 'planned' })
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect.poll(() => saved(gh, 'max')).toMatchObject({ intensity: 'hard', title: 'Finger Max' })
  await page.clock.runFor(2000)
  await expect.poll(() => gh.get<Record<string, object>>(`checkins/${DAY.slice(0, 4)}.json`)?.[DAY]).toMatchObject({ finger: 3, knee: 4 })
})

test('Kalender: ☰ wechselt zwischen Übersicht und Detail und bleibt gemerkt', async ({ page }) => {
  await setup(page)
  await page.goto('/#/kalender')
  const toggle = page.getByRole('button', { name: 'Details anzeigen' })
  await toggle.click()
  await expect(page.locator('.cal.detail')).toBeVisible()
  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
})

test('Boulder als Projekt merken: Versuche und Highpoint erscheinen in der Auswertung', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/tracker?type=board')
  await page.getByRole('button', { name: "Los geht's" }).click()
  await page.getByRole('button', { name: '7a', exact: true }).click()
  await page.getByRole('button', { name: 'Als Projekt merken' }).click()
  await page.getByRole('button', { name: /Projekt$/ }).last().click()
  await page.getByLabel('Highpoint').fill('bis Zug 6')
  await page.getByRole('button', { name: '+ Speichern' }).click()
  await page.getByRole('button', { name: 'Session beenden' }).click()
  await page.getByRole('button', { name: 'Session speichern' }).click()
  await page.waitForURL(/#\/s\//)
  await expect.poll(() => gh.get<{ projects?: object[] }>('config.json').projects?.length).toBe(1)
  await page.goto('/#/klettern/board')
  await expect(page.getByText('Highpoint: bis Zug 6')).toBeVisible()
  await expect(page.locator('.project')).toContainText('1 Versuch an 1 Tag')
})

test('alter Gerätespeicher (localStorage) wird übernommen und Ungespeichertes hochgeladen', async ({ page }) => {
  const gh = await setup(page)
  gh.mode = 'offline'
  await page.addInitScript(
    ({ plan, config, month }) => {
      if (sessionStorage.getItem('alt')) return
      sessionStorage.setItem('alt', '1')
      localStorage.setItem('ta-cache-v1', JSON.stringify({ sessions: { [month]: { data: plan, sha: 's2' } }, strava: {} }))
      localStorage.setItem('ta-config-v1', JSON.stringify(config))
      localStorage.setItem('ta-config-pending', JSON.stringify({ ...config, hrEasyMax: 141 }))
      localStorage.setItem('ta-outbox-v1', JSON.stringify([{ month, upserts: [{ ...plan[2], status: 'done' }], deletes: [], message: 'alt' }]))
    },
    { plan, config, month: DAY.slice(0, 7) },
  )
  await page.goto('/#/s/lauf')
  await expect(page.locator('.detail-head')).toContainText('Erledigt')
  gh.mode = 'ok'
  await page.reload()
  await expect.poll(() => saved(gh, 'lauf')?.status).toBe('done')
  await expect.poll(() => gh.get<typeof config>('config.json').hrEasyMax).toBe(141)
  expect(saved(gh, 'max')?.status).toBe('planned')
})

test('Pulszonen: Einheit und Auswertung rechnen nach geänderten Grenzen neu', async ({ page }) => {
  const gh = await setup(page)
  // 30 min bei 140, 20 min bei 155, 10 min bei 180
  const sec = Array.from({ length: 41 }, (_, i) => ({ 0: 1800, 15: 1200, 40: 600 })[i] ?? 0).join(',')
  gh.set(`strava/${DAY.slice(0, 7)}.json`, [
    { id: 'strava-1', date: '2026-03-08', section: 'endurance', type: 'run', status: 'done', title: 'Waldlauf', durationMin: 60, source: 'strava', endurance: { stravaId: 1, distanceKm: 10, movingTimeMin: 60, avgHr: 152, hrSec: `140:${sec}`, hr20: 168, drift: 3.4, bestRun: { 1000: 260 } } },
  ])
  await page.goto('/#/ausdauer/run')
  const row = (z: string) => page.locator('.zone-row', { hasText: z })
  await expect(row('Z2')).toContainText('30 min')
  await expect(row('Z3')).toContainText('20 min')
  await expect(row('Z4')).toContainText('10 min')
  await page.getByRole('button', { name: '4:20 (4:20)' }).first().click()
  await expect(page.getByRole('heading', { name: 'Waldlauf' })).toBeVisible()
  await expect(page.getByText('3,4 %')).toBeVisible()
  await page.goto('/#/einstellungen/ausdauer')
  await page.getByLabel('Schwellenpuls').first().fill('190')
  await page.getByRole('button', { name: 'Zonen berechnen' }).first().click()
  await expect(page.getByLabel('Z2 bis').first()).toHaveValue('158')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect.poll(() => gh.get<{ hrZones?: { foot: object } }>('config.json').hrZones?.foot).toEqual({ z1: 129, easy: 158, hard: 181, z4: 200 })
  await page.goto('/#/s/strava-1')
  await expect(row('Z2')).toContainText('50 min')
})

test('Trainingsstand und Wochenlast zeigen Gemachtes und den Plan', async ({ page }) => {
  const gh = await setup(page)
  const runs = (m: string, days: number[]) => days.map((d) => ({ id: `r${m}${d}`, date: `2026-${m}-${String(d).padStart(2, '0')}`, section: 'endurance', type: 'run', status: 'done', title: 'Lauf', durationMin: 60, endurance: { avgHr: 145, movingTimeMin: 60 } }))
  gh.set('sessions/2026-02.json', runs('02', [2, 5, 9, 12, 16, 19, 23, 26]))
  await page.goto('/#/auswertung')
  await expect(page.getByText('Heute:')).toBeVisible()
  await expect(page.getByText('so geht es mit deinem Plan weiter').or(page.getByText('noch nichts geplant'))).toBeVisible()
  await expect(page.getByText(/^Diese Woche mit Plan: \d+ Punkte/)).toBeVisible()
  await page.goto('/#/planung')
  await expect(page.getByText('Trainieren im 4-Wochen-Rhythmus')).toBeVisible()
})

test('Seil: Top mit Blocks samt Anzahl erfassen, zählt nicht als geschafft', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/tracker?type=rope')
  await page.getByRole('button', { name: "Los geht's" }).click()
  await page.getByRole('button', { name: '7a', exact: true }).click()
  await page.getByRole('button', { name: 'Top mit Blocks' }).click()
  await page.getByRole('button', { name: 'Ein Block mehr' }).click()
  await expect(page.getByRole('group', { name: 'Anzahl Blocks' })).toContainText('2Blocks')
  await page.getByRole('button', { name: '+ Speichern' }).click()
  await expect(page.locator('.trk-row')).toContainText('Top, 2 Blocks')
  // Zurück auf Rotpunkt: Anzahl Blocks verschwindet wieder
  await page.getByRole('button', { name: 'Top mit Blocks' }).click()
  await page.getByRole('button', { name: 'Rotpunkt' }).click()
  await expect(page.getByRole('group', { name: 'Anzahl Blocks' })).toHaveCount(0)
  await page.getByRole('button', { name: '+ Speichern' }).click()
  await page.getByRole('button', { name: 'Session beenden' }).click()
  await page.getByRole('button', { name: 'Session speichern' }).click()
  await expect(page.getByText('1 von 2 geschafft · 1 mit Blocks')).toBeVisible()
  type R = { type: string; problems?: { result: string; sent: boolean; blocks?: number }[] }
  const rope = () => (gh.get<R[]>(MONTH) ?? []).find((s) => s.type === 'rope')
  await expect.poll(() => rope()?.problems?.length).toBe(2)
  expect(rope()!.problems![0]).toMatchObject({ grade: '7a', result: 'blocks', blocks: 2, sent: false })
  expect(rope()!.problems![1]).toMatchObject({ result: 'redpoint', sent: true })
  expect(rope()!.problems![1].blocks).toBeUndefined()
})

test('Tindeq verliert die Verbindung: Training hält an und macht danach weiter', async ({ page }) => {
  await setup(page)
  await page.goto('/#/train/kurz')
  await page.getByRole('button', { name: 'Progressor verbinden' }).click()
  await page.getByRole('button', { name: '▶ Start' }).click()
  await page.clock.runFor(6_000)
  await page.evaluate(() => localStorage.setItem('ta-demo-force', '0'))
  await page.clock.runFor(4_000)
  await expect(page.getByRole('alert')).toContainText('Das Training ist angehalten')
  await page.clock.runFor(10_000)
  await expect(page.getByText('Wie sauber war die Ausführung?')).toBeHidden()
  await page.evaluate(() => localStorage.setItem('ta-demo-force', '1'))
  await page.getByRole('button', { name: 'Neu verbinden' }).click()
  await expect(page.getByRole('alert')).toBeHidden()
})

test('Gewohnheit abhaken, sie zählt nicht als Einheit', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [...plan, { id: 'roll', date: DAY, section: 'health', type: 'rehab', status: 'planned', title: 'Blackroll Oberschenkel', durationMin: 5 }])
  await page.goto('/#/heute')
  const habit = page.getByRole('button', { name: /Blackroll/ })
  await habit.click()
  await expect(habit).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => saved(gh, 'roll')?.status).toBe('done')
  await expect(page.locator('.today-card')).toHaveCount(3)
  await expect(page.getByRole('heading', { name: 'Erledigt' })).toBeHidden()
})

test('Werte der Uhr: Schlaf wird vorgeschlagen, hoher Ruhepuls fällt auf', async ({ page }) => {
  const gh = await setup(page)
  for (let i = 1; i <= 8; i++) gh.set(`health/2026-03-0${i}.json`, { sleepMin: 450, restHr: 45, hrv: 60 })
  gh.set(`health/${DAY}.json`, { sleepMin: 340, restHr: 52, hrv: 58 })
  await page.goto('/#/heute')
  await expect(page.locator('.watch-sleep')).toContainText('schlecht')
  await expect(page.getByText('Ruhepuls 52 (dein Schnitt 45)')).toBeVisible()
  // Ein einzelner Tag mit hohem Puls zählt nicht, der kurze Schlaf schon
  await expect(page.locator('.verdict')).toContainText('Heute locker')
  await expect(page.locator('.verdict')).toContainText('Schlecht geschlafen')
  await page.getByRole('button', { name: /Ruhepuls 52/}).click()
  await expect(page.getByRole('heading', { name: 'Ruhepuls Ø 46 bpm' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Schlaf Ø 7 h 18' })).toBeVisible()
})

test('Garmin: Fehler beim Abgleich ist sichtbar, «Jetzt abgleichen» holt das neue Ergebnis', async ({ page }) => {
  const gh = await setup(page)
  gh.set('intervals-status.json', { at: `${DAY}T05:00:00Z`, ok: false, okAt: '2026-03-09T20:00:00Z', errors: ['Tageswerte: 503 weg'] })
  await page.goto('/#/einstellungen')
  await expect(page.locator('.set-row', { hasText: 'Garmin' })).toContainText('Fehler')
  await page.locator('.set-row', { hasText: 'Garmin' }).click()
  const card = page.locator('.watch-sync')
  await expect(card).toContainText('Fehler beim Abgleich, heute 06:00. Zuletzt geklappt: 9.3. 21:00.')
  await expect(card).toContainText('Tageswerte: 503 weg')
  await card.getByRole('button', { name: 'Jetzt abgleichen' }).click()
  await expect.poll(() => gh.dispatched).toEqual(['intervals-sync'])
  gh.set('intervals-status.json', { at: `${DAY}T07:01:00Z`, ok: true, okAt: `${DAY}T07:01:00Z`, planned: 2, changed: 1 })
  gh.set('sync-status.json', { garmin: { at: `${DAY}T07:01:00Z`, ok: true, okAt: `${DAY}T07:01:00Z` } })
  await page.clock.runFor(6000)
  await expect(card).toContainText('Abgeglichen heute 08:01. 2 Workouts in den nächsten zwei Wochen.')
  await expect(card.getByRole('button', { name: 'Jetzt abgleichen' })).toBeEnabled()
})

test('Einstellungen: «Jetzt synchronisieren» holt neue Strava-Aktivitäten, auch wenn man weitergeht', async ({ page }) => {
  const gh = await setup(page)
  const run = (at: string, o = {}) => ({ at, ok: true, okAt: at, ...o })
  gh.set('sync-status.json', { strava: run(`${DAY}T05:00:00Z`), garmin: run('2026-03-09T20:00:00Z', { at: `${DAY}T05:00:00Z`, ok: false, error: '503 weg' }) })
  await page.goto('/#/einstellungen')
  const card = page.locator('.sync-status')
  const row = page.locator('.set-row', { hasText: 'Datenspeicher & Sync' })
  await expect(row).toContainText('Fehler')
  await expect(card).toHaveCount(0)
  await row.click()
  await expect(card).toContainText('503 weg')
  await card.getByRole('button', { name: 'Jetzt synchronisieren' }).click()
  await expect.poll(() => gh.dispatched).toEqual(['intervals-sync'])
  await expect(card.getByRole('button', { name: 'Synchronisiert …' })).toBeDisabled()
  await page.clock.runFor(6000) // noch nichts Neues
  await expect(card.getByRole('button')).toBeDisabled()

  await page.evaluate(() => void (location.hash = '#/heute'))
  await expect(card).toHaveCount(0)
  gh.set('strava/2026-03.json', [{ id: 'strava-1', date: DAY, section: 'endurance', type: 'run', status: 'done', title: 'Testlauf aus Strava', durationMin: 30, source: 'strava' }])
  gh.set('sync-status.json', { strava: run(`${DAY}T07:01:00Z`), garmin: run(`${DAY}T07:01:00Z`) })
  await page.clock.runFor(6000)
  await expect(page.getByText('Testlauf aus Strava').first()).toBeVisible()

  await page.evaluate(() => void (location.hash = '#/einstellungen'))
  await expect(row).toContainText('GitHub')
  await row.click()
  await expect(card).toContainText('heute, 08:01')
  await expect(card).toContainText('Fertig, die neuen Daten sind da.')
  await expect(card.getByRole('button', { name: 'Jetzt synchronisieren' })).toBeEnabled()
})

test('Knie: Nachfrage nach langem Langlauf, Auswertung zeigt ab wann es reagiert', async ({ page }) => {
  const gh = await setup(page)
  const ski = (id: string, date: string, durationMin: number, o = {}) => ({ id, date, section: 'endurance', type: 'xcski', status: 'done', title: 'Langlauf', durationMin, ...o })
  gh.set(MONTH, [...plan, ski('kurz1', '2026-03-09', 40), ski('lang', '2026-03-09', 150), ski('ok', '2026-03-05', 80, { pain: { knee1h: 0 } })])
  await page.goto('/#/heute')
  await expect(page.getByRole('group', { name: 'Knie bei Belastung', exact: true })).toBeVisible()
  const card = page.locator('section', { hasText: 'Reaktion nach der Einheit: Knie' })
  await expect(card.locator('.card')).toHaveCount(1)
  await card.getByRole('group', { name: 'Knie bei Belastung, 1 h danach' }).getByRole('button', { name: '4', exact: true }).click()
  await card.getByRole('button', { name: 'Speichern' }).click()
  await expect.poll(() => (saved(gh, 'lang') as { pain?: object } | undefined)?.pain).toEqual({ knee1h: 4 })
  await page.goto('/#/mobilitaet/knie')
  await expect(page.getByRole('row', { name: /Langlauf/ })).toContainText('1 h 202 h 304/10')
})

test('Verletzung anlegen, Übung abhaken, Frage beantworten, als verheilt markieren', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/mobilitaet/reha')
  await page.getByRole('button', { name: '+ Verletzung' }).click()
  await page.getByLabel('Körperstelle').selectOption({ label: 'Schulter' })
  await page.getByLabel('Name', { exact: true }).fill('Schulter rechts')
  await page.getByRole('button', { name: '+ Schulter-Aussenrotation Seitenlage' }).click()
  // DAY ist ein Dienstag
  await page.getByRole('group', { name: 'Wochentage' }).getByRole('button', { name: 'Di' }).click()
  await page.getByRole('button', { name: '+ Auf der Seite schlafen schmerzfrei?' }).click()
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Schulter rechts/ })).toBeVisible()
  await expect.poll(() => gh.get<{ injuries?: { part: string; questions: object[] }[] }>('config.json').injuries?.[0]).toMatchObject({ part: 'shoulder', questions: [{}, { kind: 'yesno' }] })

  await page.goto('/#/heute')
  const reha = page.locator('.rehab-card')
  await expect(page.getByRole('group', { name: 'Schulter', exact: true })).toBeVisible() // im Tages-Check
  await reha.getByRole('group', { name: 'Auf der Seite schlafen schmerzfrei?' }).getByRole('button', { name: 'Ja' }).click()
  await reha.getByRole('button', { name: 'Erledigt', exact: true }).click()
  await expect.poll(() => (gh.get<S[]>(MONTH) ?? []).find((s) => s.title === 'Reha Schulter rechts')?.status).toBe('done')
  await expect(reha.getByRole('button', { name: 'Erledigt', exact: true })).toBeHidden()

  await reha.getByRole('button', { name: /Schulter rechts/ }).click()
  await expect(page.locator('.rehab-n')).toHaveText('1/4')
  await expect(page.locator('.answers')).toContainText('Ja')
  await page.getByRole('navigation').getByRole('button', { name: 'Auswertung' }).click()
  await page.getByRole('button', { name: 'Gesundheit' }).click()
  await page.getByRole('button', { name: 'Physio & Reha' }).click()
  await expect(page.getByRole('heading', { name: 'Gemacht an 1 von 30 Tagen' })).toBeVisible()
  await expect(page.locator('.answers')).toContainText('Ja')
  await page.getByRole('button', { name: 'Übungen und Fragen bearbeiten' }).click()
  await page.getByRole('button', { name: 'Verheilt' }).click()
  await page.goto('/#/heute')
  await expect(page.getByRole('heading', { name: 'Heute geplant' })).toBeVisible()
  await expect(reha).toBeHidden()
})

test('Woche als frei markieren und Intervalle planen', async ({ page }) => {
  const gh = await setup(page)
  gh.set('config.json', { ...config, planBlocks: [{ id: 'b', name: 'Block 1', start: '2026-03-09' }] })
  await page.goto('/#/planung')
  await page.getByRole('button', { name: 'Als frei markieren' }).click()
  await expect.poll(() => gh.get<{ freeWeeks?: string[] }>('config.json').freeWeeks).toEqual(['2026-03-09'])
  await page.goto(`/#/neu?date=2026-03-12&type=run`)
  await page.getByRole('button', { name: '+ Ablauf mit Intervallen' }).click()
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('4 × 8 min Z4, 3 min locker')).toBeVisible()
  await expect(page.getByText('Ablauf (1 h 09)')).toBeVisible()
})

test('FTP eintragen und Watt bei einer Radeinheit sehen', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/einstellungen/ftp')
  await page.getByLabel('Aus dem Rampentest').fill('280')
  await page.getByRole('button', { name: '75 % übernehmen' }).click()
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Aktuell gilt 210 W')).toBeVisible()
  await expect.poll(() => gh.get<{ ftp?: { watts: number }[] }>('config.json').ftp?.[0].watts).toBe(210)
  await page.goto('/#/neu?date=2026-03-12&type=ride')
  await page.getByRole('button', { name: '+ Ablauf mit Intervallen' }).click()
  const step = page.locator('.editor-block').nth(1)
  await step.getByText('Leistung', { exact: true }).click()
  await step.getByLabel('% der FTP von', { exact: true }).fill('90')
  await step.getByLabel('% der FTP bis', { exact: true }).fill('95')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('4 × 8 min 189–200 W (90–95 %), 3 min locker')).toBeVisible()
})

test('unveränderte Dateien werden nicht erneut geladen', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/heute')
  await expect(page.getByText('Finger Max')).toBeVisible()
  await page.waitForLoadState('networkidle')
  const before = gh.reads
  await page.clock.fastForward('06:00')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => gh.trees).toBeGreaterThan(1)
  await page.waitForLoadState('networkidle')
  expect(gh.reads - before).toBe(0)
})

test('Einheit: Übung antippen öffnet die Bibliothek, Kästchen hakt ab, Zurück landet an derselben Stelle', async ({ page }) => {
  const gh = await setup(page)
  const names = ['Scapula-Klimmzüge', 'Bankdrücken', 'Einarmiges Rudern links', 'Aussenrotation in Seitlage links', 'Umgekehrte Handgelenkcurls', 'L-Sitz am Boden', 'Reverse Crunch', 'Lateral Step-down links']
  const codes = ['scap-pullup', 'bench', 'db-row', 'side-er', 'reverse-wrist', 'l-sit-floor', 'reverse-crunch', undefined]
  const exercises = [...names.map((name, i) => ({ name, code: codes[i], sets: 3, reps: 8 })), { name: 'Gym' }]
  gh.set(MONTH, [{ id: 'kraft', date: DAY, section: 'climbing', type: 'strength', status: 'planned', planId: 'b', title: 'Kraft', exercises }])
  await page.goto('/#/s/kraft')

  await page.getByRole('checkbox', { name: 'Bankdrücken erledigt' }).click()
  await expect.poll(() => (saved(gh, 'kraft') as unknown as { exercises: { done?: boolean }[] }).exercises[1].done).toBe(true)
  await expect(page).toHaveURL(/#\/s\/kraft$/)
  // Ohne Eintrag in der Bibliothek gibt es nichts zu öffnen
  await expect(page.getByRole('button', { name: /^Gym/ })).toHaveCount(0)

  const row = page.getByRole('button', { name: /Lateral Step-down links/ })
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' })) // nicht unter der Fussleiste
  const y = await page.evaluate(() => window.scrollY)
  expect(y).toBeGreaterThan(0)
  await row.click()
  await expect(page).toHaveURL(/#\/uebungen\/step-down$/)
  await expect(page.locator('.ex-anim svg')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Wo du es spüren solltest' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ausführung' })).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await page.getByRole('button', { name: '‹ Zurück' }).click()
  await expect(row).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y)
})

test('Übungsbibliothek: Suche filtert, bleibt nach «Zurück» stehen und lässt sich löschen', async ({ page }) => {
  await setup(page)
  await page.goto('/#/uebungen')
  const box = page.getByRole('searchbox', { name: 'Übungen durchsuchen' })
  const tiles = page.locator('.ex-tile')
  await expect(tiles.first()).toBeVisible()
  const all = await tiles.count()

  await box.fill('kreuzheben')
  await expect(tiles.first()).toContainText(/kreuzheben/i)
  expect(await tiles.count()).toBeLessThan(all)
  await page.getByRole('button', { name: /^Rumänisches Kreuzheben/ }).click()
  await expect(page).toHaveURL(/#\/uebungen\/rdl$/)
  await page.getByRole('button', { name: '‹ Zurück' }).click()
  await expect(box).toHaveValue('kreuzheben')

  await box.fill('xyzxyz')
  await expect(page.getByText('Keine Übung zu «xyzxyz» gefunden')).toBeVisible()
  await page.getByRole('button', { name: 'Suche löschen' }).click()
  await expect(box).toHaveValue('')
  await expect(tiles).toHaveCount(all)
})

test('Muskelkarte: Bereich antippen hebt ihn hervor und blendet die anderen ab', async ({ page }) => {
  await setup(page)
  await page.goto('/#/uebungen/weighted-pullup')
  const chip = page.getByRole('button', { name: 'Bizeps' })
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-region="biceps"]')).toHaveClass(/sel/)
  await expect(page.locator('[data-region="lats"]')).toHaveClass(/dim/)
  await chip.click()
  await expect(page.locator('.bodymap .dim')).toHaveCount(0)
})

test('Routinen-Timer zeigt das Bild, Antippen startet die Animation, die nächste Übung beginnt wieder mit dem Bild', async ({ page }) => {
  await setup(page)
  await page.goto('/#/routine/warmup-8')
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  const ex = page.locator('.routine-ex')
  const picture = () => ex.locator('svg').innerHTML()
  const still = await picture()
  await page.waitForTimeout(400)
  expect(await picture()).toBe(still)
  await ex.getByRole('button', { name: 'Animation abspielen' }).click()
  await expect.poll(picture).not.toBe(still)
  await ex.getByRole('button', { name: 'Animation anhalten' }).click()
  expect(await picture()).toBe(still)
  await ex.getByRole('button', { name: 'Animation abspielen' }).click()
  const name = await ex.locator('b').innerText()
  await expect(async () => {
    await page.getByRole('button', { name: /weiter|überspringen|⏭/i }).last().click()
    expect(await ex.locator('b').innerText()).not.toContain(name.replace(/^Als Nächstes: /, ''))
  }).toPass()
  await expect(ex.getByRole('button', { name: 'Animation abspielen' })).toBeVisible()
})

test.describe('am Laptop', () => {
  test.use({ viewport: { width: 1440, height: 850 } })
  test('öffnet mit der Übersicht, auch über ein Lesezeichen auf Heute; Heute bleibt erreichbar', async ({ page }) => {
    const gh = await setup(page)
    gh.set(`health/${DAY}.json`, { sleepMin: 440, restHr: 45, hrv: 60 })
    await page.goto('/#/heute')
    await expect(page.getByRole('heading', { name: 'Wie müde bin ich?' })).toBeVisible()
    await expect(page.getByText('Letzte Nacht: 7 h 20 Schlaf · Ruhepuls 45 · HRV 60 ms')).toBeVisible()
    await expect(page.getByRole('img', { name: /Ruhepuls der letzten 84 Tage/ })).toBeVisible()
    await expect(page).toHaveURL(/#\/uebersicht/)
    await page.getByRole('group', { name: 'Muskelkarte zeigt' }).getByRole('button', { name: 'Nur Kraft' }).click()
    await expect(page.getByText('keine Übungen mit Muskelzuordnung')).toBeVisible()
    await expect(page.getByText('Kraft- und Reha-Übungen, letzte 7 Tage')).toBeVisible()
    await page.getByRole('group', { name: 'Zeitraum der Muskelkarte' }).getByRole('button', { name: '28 Tage' }).click()
    await expect(page.getByText('Kraft- und Reha-Übungen, letzte 28 Tage')).toBeVisible()
    await page.getByRole('group', { name: 'Muskelkarte zeigt' }).getByRole('button', { name: 'Ermüdung' }).click()
    await expect(page.getByText('Geschätzter Stand jetzt, 08:00 Uhr')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Zeitraum der Muskelkarte' })).toHaveCount(0)
    await page.getByRole('navigation').getByRole('button', { name: 'Heute' }).click()
    await expect(page.getByText("Wie geht's dir heute?")).toBeVisible()
  })
})

// iPad Safari meldet sich als Mac mit Touchscreen
for (const [name, viewport] of [['11 Zoll', { width: 1180, height: 760 }], ['13 Zoll', { width: 1366, height: 950 }]] as const)
  test.describe(`am iPad quer, ${name}`, () => {
    test.use({ viewport, hasTouch: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15' })
    test('Heute bleibt Startseite, die Übersicht ist ein Reiter und hochkant weg', async ({ page }) => {
      await setup(page)
      await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }))
      await page.goto('/')
      await expect(page).toHaveURL(/#\/heute/)
      await page.getByRole('navigation').getByRole('button', { name: 'Übersicht' }).tap()
      await expect(page.getByRole('heading', { name: 'Wie müde bin ich?' })).toBeVisible()
      // Antippen zeigt die Werte, daneben tippen schliesst sie
      const chart = page.getByRole('img', { name: /Ermüdung der Finger der letzten/ })
      await chart.tap()
      await expect(page.locator('.ov-tip')).toBeVisible()
      await page.getByRole('heading', { name: 'Ausdauer', exact: true }).tap()
      await expect(page.locator('.ov-tip')).toHaveCount(0)
      await page.setViewportSize({ width: viewport.height, height: viewport.width })
      await expect(page.getByRole('navigation').getByRole('button', { name: 'Übersicht' })).toHaveCount(0)
    })
  })

test('am iPhone bleibt Heute die Startseite', async ({ page }) => {
  await setup(page)
  await page.goto('/')
  await expect(page).toHaveURL(/#\/heute/)
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Übersicht' })).toHaveCount(0)
})

test('Muskelbild erscheint am Ende, sobald das Training erledigt ist', async ({ page }) => {
  await setup(page)
  await page.goto('/#/s/lauf')
  await expect(page.getByRole('heading', { name: 'Dauerlauf' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Trainierte Muskeln' })).toBeHidden()
  await page.getByRole('button', { name: 'Als erledigt markieren' }).click()
  await expect(page.getByRole('img', { name: 'Trainierte Muskeln' })).toBeVisible()
  const calf = page.getByRole('button', { name: 'Waden' })
  await calf.click()
  await expect(calf).toHaveAttribute('aria-pressed', 'true')
})

test('Kraft-Log: L-Sitz und Plank in Sekunden, Klimmzüge in Wiederholungen', async ({ page }) => {
  const gh = await setup(page)
  const exercises = [
    { name: 'Klimmzüge mit Zusatzgewicht', code: 'weighted-pullup', sets: 1, reps: 4, load: '+20 kg' },
    { name: 'L-Sitz am Boden', code: 'l-sit-floor', sets: 2, durationSec: 15 },
  ]
  // Alter Eintrag: Sekunden standen als Wiederholungen
  const old = { id: 'alt', date: DAY, section: 'climbing', type: 'strength', status: 'done', title: 'Alt', exercises: [{ name: 'Unterarmstütz (Plank)', code: 'plank', sets: 1, reps: 180, setsDetail: [{ reps: 180 }], done: true }] }
  gh.set(MONTH, [{ id: 'halten', date: DAY, section: 'climbing', type: 'strength', status: 'planned', title: 'Kraft', exercises }, old])
  await page.goto('/#/s/alt')
  await expect(page.getByText('180 s', { exact: true })).toBeVisible()

  await page.goto('/#/s/halten')
  await page.getByRole('button', { name: /starten/i }).first().click()
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.getByLabel('Wiederholungen')).toHaveValue('4')
  const sec = page.getByLabel('Sekunden')
  await expect(sec).toHaveCount(2)
  await expect(sec.first()).toHaveValue('15')
  await sec.last().fill('20')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Satz erledigt' }).first().click()
  await page.getByRole('button', { name: 'Training beenden' }).click()
  await expect(page.getByText('L-Sitz am Boden: 15 s, 20 s')).toBeVisible()
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => saved(gh, 'halten')?.status).toBe('done')
  const ex = (saved(gh, 'halten') as unknown as { exercises: { reps?: number; setsDetail: object[] }[] }).exercises
  expect(ex[0]).toMatchObject({ reps: 4, setsDetail: [{ kg: 20, reps: 4 }] })
  expect(ex[1].setsDetail).toEqual([{ sec: 15 }, { sec: 20 }])
  await expect(page.getByText('15 s · 20 s')).toBeVisible()
})

test('Mobilität: Übung wiederholen, nach dem Beenden fortsetzen, beides steht in der Einheit', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/routine/warmup-8')
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  const ex = page.locator('.routine-ex b')
  await page.getByRole('button', { name: 'Mehr', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Übung wiederholen' })).toBeDisabled()
  await page.getByRole('button', { name: 'Mehr', exact: true }).click()
  await page.clock.runFor(56_500) // 10 s Vorbereitung + 45 s Armkreisen: jetzt Pause
  await expect(ex).toHaveText(/^Schulter/)
  await more(page, /^Armkreisen.*: Übung wiederholen$/)
  await expect(ex).toHaveText(/^Als Nächstes: Armkreisen/)
  await page.clock.runFor(56_500)
  await expect(ex).toHaveText(/^Schulter/)
  await more(page, 'Beenden')
  await expect(page.getByText('1/7')).toBeVisible()
  await page.getByLabel(/^Deine Notiz/).fill('Schulter eng')
  // Auch nach dem Neuladen noch fortsetzbar
  await page.reload()
  await page.getByRole('button', { name: 'Training fortsetzen' }).click()
  await expect(ex).toHaveText(/^Schulter/)
  await page.clock.runFor(10_000) // wartet auf «Weiter»
  await expect(ex).toHaveText(/^Schulter/)
  for (let i = 0; i < 60 && (await ex.isVisible()); i++) {
    if (await onward(page).isVisible()) await onward(page).click()
    else await page.clock.fastForward(61_000) // je ein Schritt
  }
  await expect(page.getByText('7/7')).toBeVisible()
  // Ganz durch: beginnt vor der letzten Übung, Gemachtes zählt weiter
  await page.getByLabel(/^Deine Notiz/).fill('Hüfte eng')
  await page.getByRole('button', { name: 'Training fortsetzen' }).click()
  await expect(ex).toBeVisible()
  await more(page, 'Beenden')
  await expect(page.getByText('7/7')).toBeVisible()
  await expect(page.getByLabel(/^Deine Notiz/)).toHaveValue('Hüfte eng')
  await page.getByRole('button', { name: '✓ Speichern' }).click()
  type E = { exercises: { sets: number; done: boolean }[]; comment: string }
  const last = () => (gh.get<(S & E)[]>(MONTH) ?? []).find((s) => s.comment === 'Hüfte eng')
  await expect.poll(() => last()?.exercises.map((e) => e.sets)).toEqual([1, 2, 1, 1, 1, 2, 1])
  expect(last()!.exercises.every((e) => e.done)).toBe(true)
})

test('Geplante Mobilität: 10 s für den Seitenwechsel, vor der nächsten Übung wartet der Timer', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [
    {
      id: 'mob', date: DAY, section: 'health', type: 'mobility', status: 'planned', title: 'Hüfte', durationMin: 10, intensity: 'easy',
      exercises: [{ name: 'Taube', code: 'pigeon', sets: 1, durationSec: 30 }, { name: 'Tiefe Hocke', code: 'deep-squat', sets: 1, durationSec: 30 }],
    },
  ])
  await page.goto('/#/routine/plan?plan=mob')
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  const next = page.getByRole('button', { name: 'Überspringen' })
  const sec = page.locator('.routine-sec')
  await next.click() // Vorbereitung
  await next.click() // rechts
  await expect(page.locator('.hang-phase')).toHaveText('Seite wechseln')
  await expect(sec).toHaveText(/^(10|9)$/)
  await next.click()
  await next.click() // links
  const phase = page.locator('.hang-phase')
  await expect(phase).toHaveText('Nächste Übung')
  await page.clock.runFor(180_000)
  await expect(phase).toHaveText('Nächste Übung')
  await expect(page.locator('.routine-ex b').first()).toHaveText('Tiefe Hocke')
  await onward(page).click()
  await expect(phase).toHaveText('Bereit machen')
  await expect(sec).toHaveText(/^(5|4)$/)
  await page.clock.runFor(5_200)
  await expect(phase).toHaveText('Halten / bewegen')
})

test('Geplante Mobilität: alle Sätze laufen, übersprungene Zeit wird nicht gezählt', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [
    {
      id: 'mob', date: DAY, section: 'health', type: 'mobility', status: 'planned', title: 'Schulter', durationMin: 10, intensity: 'easy',
      exercises: [
        { name: 'Wandgleiten mit Abheben', code: 'wall-slide', sets: 3, durationSec: 40 },
        { name: 'Rotation links', code: 'open-book', sets: 2, durationSec: 60 },
        { name: 'Rotation rechts', code: 'open-book', sets: 2, durationSec: 60 },
        { name: 'Lat-Dehnung', code: 'chair-lat', sets: 2, durationSec: 60 },
        { name: 'Brust im Türrahmen', code: 'doorway-pec', sets: 1, durationSec: 60 },
      ],
    },
  ])
  await page.goto('/#/routine/plan?plan=mob')
  await expect(page.getByText('3 × 40 s')).toBeVisible()
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  // 10 s Vorbereitung, 10 min Übungen, 5 Satzpausen zu 30 s, 2 Seitenwechsel zu 10 s, 3 Übungswechsel zu 1 min
  await expect(page.locator('.hang-top')).toContainText('noch 16 min')
  const next = page.getByRole('button', { name: 'Überspringen' })
  const side = page.locator('.routine-side')
  const phase = page.locator('.hang-phase')
  await page.clock.runFor(10_200 + 40_200)
  await expect(phase).toHaveText('Satzpause')
  await expect(page.locator('.routine-sec')).toHaveText(/^(30|29)$/)
  await expect(page.getByText('Satz 2/3')).toBeVisible()
  await page.clock.runFor(30_200 + 40_200 + 30_200 + 40_200) // je 30 s Pause, Sätze 2 und 3
  await expect(phase).toHaveText('Nächste Übung')
  await onward(page).click()
  await next.click()
  await expect(side).toHaveText('LINKS')
  await page.clock.runFor(60_200)
  await next.click() // Satzpause
  await page.clock.runFor(20_000)
  await next.click() // zweiter Satz links nur 20 s
  await expect(phase).toHaveText('Seite wechseln')
  await expect(side).toHaveText('RECHTS')
  for (let i = 0; i < 4; i++) await next.click() // Rotation rechts übersprungen
  await expect(page.locator('.routine-ex b').first()).toHaveText('Lat-Dehnung')
  await onward(page).click()
  await next.click()
  await page.clock.runFor(30_000)
  await more(page, 'Beenden')
  await expect(page.getByText('3/5')).toBeVisible()
  // Angefangener Satz läuft nach dem Fortsetzen weiter und zählt nur einmal
  await page.getByRole('button', { name: 'Training fortsetzen' }).click()
  await page.getByRole('button', { name: 'Fortsetzen', exact: true }).click()
  await page.clock.runFor(30_200)
  await more(page, 'Beenden')
  await page.getByRole('button', { name: '✓ Speichern' }).click()
  await expect.poll(() => saved(gh, 'mob')?.status).toBe('done')
  const ex = (saved(gh, 'mob') as unknown as { exercises: { sets: number; durationSec: number; done: boolean; notes?: string }[] }).exercises
  expect(ex.map((e) => [e.sets, e.durationSec, e.done, e.notes])).toEqual([
    [3, 40, true, undefined],
    [2, 40, true, '60 s, 20 s'],
    [2, 60, false, undefined],
    [1, 60, true, undefined],
    [2, 60, false, undefined],
  ])
})

test('Mobilität: Satz oder ganze Übung wiederholen', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [{ id: 'mob', date: DAY, section: 'health', type: 'mobility', status: 'planned', title: 'Schulter', exercises: [{ name: 'Wandgleiten', code: 'wall-slide', sets: 3, durationSec: 40 }, { name: 'Lat-Dehnung', code: 'chair-lat', sets: 1, durationSec: 60 }] }])
  await page.goto('/#/routine/plan?plan=mob')
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  const set = page.locator('.wo-prog-head b')
  const step = () => page.clock.fastForward(61_000)
  for (let i = 0; i < 4; i++) await step() // Vorbereitung, Satz 1, Pause, Satz 2
  await expect(set).toHaveText(/Satz 3\/3/)
  await more(page, 'Wandgleiten: Satz wiederholen')
  await expect(set).toHaveText(/Satz 2\/3/)
  for (let i = 0; i < 4; i++) await step() // Satz 2 und 3 mit Pausen
  // Satz 2 lief zweimal, zählt aber einmal
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ta-live-routine')!).data.log.length)).toBe(3)
  await more(page, 'Wandgleiten: Übung wiederholen')
  await expect(set).toHaveText(/Satz 1\/3/)
  for (let i = 0; i < 2; i++) await step()
  await more(page, 'Beenden')
  await page.getByRole('button', { name: '✓ Speichern' }).click()
  await expect.poll(() => (saved(gh, 'mob') as unknown as { exercises: { sets: number; done: boolean }[] }).exercises.map((e) => [e.sets, e.done])).toEqual([[1, true], [1, false]])
})

test('Fingertraining: nach dem Durchlauf fortsetzen, letzten Zug wiederholen, alle Züge bleiben', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/train/kurz')
  await page.getByRole('button', { name: 'Progressor verbinden' }).click()
  await page.getByRole('button', { name: '▶ Start' }).click()
  await page.clock.runFor(20_000)
  await page.getByRole('button', { name: 'Training fortsetzen' }).click()
  await expect(page.getByText('Wie sauber war die Ausführung?')).toBeHidden()
  await page.getByRole('button', { name: '▶ Fortsetzen' }).click()
  await page.clock.runFor(20_000)
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => saved(gh, 'kurz')?.status).toBe('done')
  expect(saved(gh, 'kurz')).toMatchObject({ finger: { progress: { done: 2, total: 2 } } })
  expect(saved(gh, 'kurz')!.finger!.results!.length).toBe(2)
})

test('Hangtimer: beenden, fortsetzen und fertig machen', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/')
  await expect(page.getByText('Finger kurz').first()).toBeVisible()
  await page.goto('/#/hangtimer/kurz')
  await page.getByRole('button', { name: '▶ Start' }).click()
  await more(page, 'Beenden')
  await expect(page.getByText('früher')).toBeVisible()
  await page.getByRole('button', { name: 'Training fortsetzen' }).click()
  await page.getByRole('button', { name: 'Fortsetzen', exact: true }).click()
  await page.clock.runFor(30_000)
  await expect(page.getByText('komplett')).toBeVisible()
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => saved(gh, 'kurz')).toMatchObject({ status: 'done', finger: { progress: { done: 2, total: 2 } } })
})

test('Kraft: ein Satz pro Bildschirm, im Wechsel, Schmerz und Rückgängig, Schluss nach dem letzten Satz', async ({ page }) => {
  const gh = await setup(page)
  const ex = (name: string, code: string, o = {}) => ({ name, code, sets: 1, reps: 5, load: '20–30 kg', ...o })
  gh.set(MONTH, [
    { id: 'kraft', date: DAY, section: 'climbing', type: 'strength', status: 'planned', planId: 'b', title: 'Kraft', exercises: [ex('Bankdrücken', 'bench-press', { sets: 2, group: 'A' }), ex('Rudern', 'db-row', { sets: 2, group: 'A' }), ex('Aussenrotation', 'external-rotation')] },
    { id: 'neu', date: DAY, section: 'climbing', type: 'strength', status: 'planned', planId: 'b', title: 'Kraft 2', exercises: [ex('Bankdrücken', 'bench-press'), ex('Rudern', 'db-row')] },
  ])
  await page.goto('/#/heute')
  await page.getByRole('button', { name: 'Starten', exact: true }).first().click()
  const title = page.locator('.focus-ex h2')
  const done = page.getByRole('button', { name: 'Satz fertig' })
  await expect(title).toHaveText('Bankdrücken')
  await expect(page.locator('nav')).toBeHidden()
  await expect(page.getByLabel('kg', { exact: true }).last()).toHaveValue('20')
  await done.click()
  await expect(title).toHaveText('Rudern')
  await expect(page.locator('.focus-rest.on')).toBeHidden()
  await done.click()
  await expect(title).toHaveText('Bankdrücken')
  await expect(page.locator('.focus-rest.on')).toBeVisible()
  await page.getByRole('button', { name: 'Auslassen', exact: true }).click()
  await expect(title).toHaveText('Rudern')
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(title).toHaveText('Bankdrücken')
  await page.getByRole('button', { name: 'Schmerzt', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '4', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Weitermachen' }).click()
  for (let i = 0; i < 3; i++) await done.click()
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => saved(gh, 'kraft')).toMatchObject({ status: 'done', exercises: [{ pain: 4, done: true }, { done: true }, { done: true }] })

  // Beim nächsten Mal fragt die App vor dem Start nach
  await page.goto('/#/heute')
  await page.getByRole('button', { name: 'Starten', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Bankdrücken')
  await page.getByRole('dialog').getByRole('button', { name: /weglassen/i }).click()
  await page.getByRole('dialog').getByRole('button', { name: /starten$/i }).click()
  await expect(title).toHaveText('Rudern')
})

test('Kurzfassung: je Übung ein Satz, zählt als erledigt', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [{ id: 'mob', date: DAY, section: 'health', type: 'mobility', status: 'planned', title: 'Schulter', durationMin: 10, exercises: [{ name: 'Wandgleiten', code: 'wall-slide', sets: 3, durationSec: 40 }, { name: 'Lat-Dehnung', code: 'chair-lat', sets: 2, durationSec: 60 }] }])
  await page.goto('/#/heute')
  await page.getByRole('button', { name: /Kurzfassung/ }).click()
  await page.getByRole('button', { name: 'Start mit Timer' }).click()
  await page.clock.runFor(50_500)
  await onward(page).click()
  await page.clock.runFor(66_000)
  await page.getByRole('button', { name: '✓ Speichern' }).click()
  await expect.poll(() => saved(gh, 'mob')).toMatchObject({ status: 'done', shortened: true, exercises: [{ sets: 1, done: true }, { sets: 1, done: true }] })
})

test('Geplantes Bouldern starten: Aufgabe sichtbar, Zeit je Versuch, landet auf dem Plan', async ({ page }) => {
  const gh = await setup(page)
  gh.set(MONTH, [{ id: 'bou', date: DAY, section: 'climbing', type: 'boulder', status: 'planned', title: 'Technik ruhig', notes: 'Sechs Boulder mit stillen Füssen', durationMin: 90 }])
  await page.goto('/#/heute')
  await page.getByRole('button', { name: 'Starten', exact: true }).click()
  await page.getByRole('button', { name: 'Ohne Angabe starten' }).click()
  await expect(page.getByText('Sechs Boulder mit stillen Füssen')).toBeVisible()
  await page.getByRole('button', { name: "Los geht's" }).click()
  for (let i = 0; i < 3; i++) {
    await page.locator('.trk-colors button').first().click()
    await page.getByRole('button', { name: /Top/ }).first().click()
    await page.locator('.trk-save').click()
    await page.clock.runFor(120_000)
  }
  await expect(page.locator('.since-last')).toContainText('2:')
  await page.getByRole('button', { name: 'Session beenden' }).click()
  await page.locator('.trk-save').click()
  await expect.poll(() => saved(gh, 'bou')?.status).toBe('done')
  const p = (saved(gh, 'bou') as unknown as { problems: { at?: string }[] }).problems
  expect(p.length).toBe(3)
  expect(p.every((x) => x.at)).toBe(true)
})

test('Ziel pausieren mit Bedingung und nächstem Schritt', async ({ page }) => {
  const gh = await setup(page)
  gh.set('config.json', { ...config, goals: [{ id: 'z', text: 'Bergtour', section: 'endurance', target: '2026-08', created: DAY }] })
  await page.goto('/#/planung')
  await page.getByRole('button', { name: /1 aktiv/ }).click()
  await page.getByRole('button', { name: 'Pausieren, nächster Schritt' }).click()
  await page.getByRole('button', { name: 'Pausiert', exact: true }).click()
  await page.getByLabel('Weiter, wenn').fill('wenn Schnee liegt')
  await page.getByLabel('Nächster Schritt').fill('Karte ansehen')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('Pausiert, weiter wenn Schnee liegt')).toBeVisible()
  await expect.poll(() => gh.get<typeof config>('config.json').goals[0]).toMatchObject({ paused: true, when: 'wenn Schnee liegt', step: 'Karte ansehen' })
})

test('Töne: Stimme wählen, bleibt auf dem Gerät gespeichert', async ({ page }) => {
  await setup(page)
  await page.goto('/#/einstellungen/toene')
  await page.getByRole('button', { name: 'Ton und Stimme' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ton und Stimme' })).toHaveAttribute('aria-pressed', 'true')
})

test('Kalender: Balken passt auf dem iPhone in die Breite, auch mit langem Monat und grosser Schrift', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-30T08:00:00+02:00') })
  await fakeGithub(page, {})
  await page.goto('/#/kalender')
  for (const font of [15, 17, 19, 23]) {
    await page.evaluate((f) => (document.documentElement.style.fontSize = `${f}px`), font)
    for (const period of ['week', 'month', 'year']) {
      await page.getByLabel('Zeitraum').selectOption(period)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${period} ${font}px`).toBeLessThanOrEqual(0)
    }
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = '17px'))
  await page.getByLabel('Zeitraum').selectOption('month')
  expect((await page.locator('.cal-head').boundingBox())!.height).toBeLessThan(50) // eine Zeile
})

test('Neue Version: Hinweis bei offener Seite, beim ersten Besuch nicht', async ({ page }) => {
  await fakeGithub(page, {})
  const change = () => page.evaluate(() => void navigator.serviceWorker.dispatchEvent(new Event('controllerchange')))
  const hint = page.getByRole('button', { name: /neue Version der App/ })
  await page.goto('/#/heute')
  await expect(page.locator('nav')).toBeVisible()
  await change() // erste Übernahme
  await expect(hint).toBeHidden()
  await change()
  await hint.click()
  await expect(hint).toBeHidden()
})
