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

test('Tindeq-Einheit starten und speichern: echte Dauer, RPE, Schmerz, Kurven in eigener Datei', async ({ page }) => {
  const gh = await setup(page)
  await page.goto('/#/train/kurz')
  await page.getByRole('button', { name: 'Progressor verbinden' }).click()
  await page.getByRole('button', { name: '▶ Start' }).click()
  await page.clock.runFor(20_000)
  await expect(page.getByText('Wie sauber war die Ausführung?')).toBeVisible()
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
