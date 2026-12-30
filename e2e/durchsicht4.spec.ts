import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fakeGithub } from './fake-github'

const DAY = '2026-03-10' // Dienstag
const MONTH = 'sessions/2026-03.json'
const CHECKS = 'checkins/2026.json'
type S = Record<string, unknown> & { id: string }
const lauf = { id: 'lauf', date: DAY, section: 'endurance', type: 'run', status: 'planned', title: 'Dauerlauf', durationMin: 40 }
const open = async (page: Page, files: Record<string, unknown> = {}, time = `${DAY}T08:00:00+01:00`) => {
  await page.clock.install({ time: new Date(time) })
  return fakeGithub(page, { 'config.json': { hrEasyMax: 150 }, [MONTH]: [lauf], ...files })
}
const one = (gh: Awaited<ReturnType<typeof open>>, id: string) => gh.get<S[]>(MONTH).find((s) => s.id === id)
const check = (gh: Awaited<ReturnType<typeof open>>, day = DAY) => gh.get<Record<string, Record<string, unknown>>>(CHECKS)?.[day]

test('zwei Geräte: verschiedene Felder bleiben beide, beim selben Feld fragt die App', async ({ page }) => {
  const gh = await open(page)
  await page.goto('/#/bearbeiten/lauf')
  await expect(page.getByLabel('Titel')).toHaveValue('Dauerlauf')
  // Das iPad ändert inzwischen Dauer und Titel
  gh.set(MONTH, [{ ...lauf, durationMin: 55, title: 'Titel vom iPad' }])
  await page.getByLabel('Titel').fill('Titel vom iPhone')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect.poll(() => one(gh, 'lauf')?.durationMin).toBe(55)
  const card = page.locator('.conflicts')
  await expect(card).toContainText('Titel vom iPad')
  await card.getByRole('button', { name: /iPad/ }).click()
  await expect.poll(() => one(gh, 'lauf')).toMatchObject({ title: 'Titel vom iPad', durationMin: 55 })
  await expect(card).toBeHidden()
})

test('verschobene Knie-Kraft erscheint am alten Tag nicht nochmals', async ({ page }) => {
  const ex = { id: 'e1', name: 'Step-down', sets: 3, reps: 10, days: [1] }
  const knie = { id: 'k1', date: '2026-03-12', movedFrom: DAY, section: 'health', type: 'rehab', status: 'planned', title: 'Knie-Kraft', injuryId: 'k', exercises: [{ name: 'Step-down', sets: 3, reps: 10 }] }
  await open(page, { 'config.json': { hrEasyMax: 150, injuries: [{ id: 'k', name: 'Knie', part: 'knee', since: '2026-01-01', exercises: [ex], questions: [] }] }, [MONTH]: [lauf, knie] })
  await page.goto('/#/heute')
  await expect(page.getByText('Dauerlauf')).toBeVisible()
  await expect(page.getByText('Step-down')).toBeHidden()
})

test('Vollsicherung: herunterladen, in ein leeres Repo zurückspielen', async ({ page }) => {
  const files = { 'curves/a.json': { '0-1': [1, 2] }, 'health/2026-03-01.json': { sleepMin: 400 }, [CHECKS]: { '2026-03-09': { knee: 1 } } }
  const gh = await open(page, files)
  await page.goto('/#/einstellungen/sicherung')
  await page.getByRole('button', { name: 'Sicherung erstellen' }).click()
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: /5 Dateien ablegen/ }).click()
  const path = await (await wait).path()
  await expect.poll(() => gh.get<{ backupAt?: string }>('config.json').backupAt).toBe(DAY)

  gh.clear()
  await page.reload()
  await page.getByLabel('Sicherung wählen').setInputFiles({ name: 's.zip', mimeType: 'application/zip', buffer: readFileSync(path) })
  await expect(page.locator('.restore')).toContainText('5 fehlen jetzt')
  await page.getByRole('button', { name: 'Nur Fehlendes zurückholen' }).click()
  await expect.poll(() => gh.get('curves/a.json')).toEqual(files['curves/a.json'])
  await expect.poll(() => one(gh, 'lauf')).toEqual(lauf)
  expect(gh.get(CHECKS)).toEqual(files[CHECKS])
})

test('Abmelden und alles löschen: warnt vor Offenem, danach ist das Gerät leer', async ({ page }) => {
  const gh = await open(page)
  await page.goto('/#/s/lauf')
  await expect(page.getByRole('heading', { name: 'Dauerlauf' })).toBeVisible()
  gh.mode = 'offline'
  await page.getByRole('button', { name: 'Als erledigt markieren' }).click()
  await page.goto('/#/einstellungen/speicher')
  await page.getByRole('button', { name: 'Abmelden und alles löschen' }).click()
  await expect(page.getByText('1 Änderung ist noch nicht hochgeladen')).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('abgemeldet', '1'))
  await page.getByRole('button', { name: 'Trotzdem löschen' }).click()
  await expect(page.locator('.pill', { hasText: 'lokal' })).toBeVisible()
  await page.goto('/#/kalender')
  await expect(page.getByText('Dauerlauf')).toBeHidden()
  expect(await page.evaluate(() => Object.values(localStorage).join())).not.toContain('Dauerlauf')
})

test('Token: neues bekommt 90 Tage, zwei Wochen vor Ablauf erinnert die App', async ({ page }) => {
  await open(page)
  await page.goto('/#/einstellungen/speicher')
  await page.getByLabel('Token', { exact: true }).fill('neu')
  await expect(page.getByLabel('Token gültig bis')).toHaveValue('2026-06-08')
  await page.getByLabel('Token gültig bis').fill('2026-03-20')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('läuft in 10 Tagen ab')).toBeVisible()
})

test('Sammeln: die zweite Änderung geht erst nach der Wartezeit hoch, beim Antippen sofort', async ({ page }) => {
  const gh = await open(page, { [MONTH]: [lauf, { ...lauf, id: 'b', title: 'Lauf B' }, { ...lauf, id: 'c', title: 'Lauf C' }] })
  await page.addInitScript(() => localStorage.setItem('ta-gather-ms', '30000'))
  const done = async (id: string) => {
    await page.goto(`/#/s/${id}`)
    await page.getByRole('button', { name: 'Als erledigt markieren' }).click()
  }
  await done('lauf')
  await expect.poll(() => one(gh, 'lauf')?.status).toBe('done')
  await done('b')
  await expect(page.getByText('1 offen')).toBeVisible()
  expect(one(gh, 'b')?.status).toBe('planned')
  await page.clock.runFor(31_000)
  await expect.poll(() => one(gh, 'b')?.status).toBe('done')
  await done('c')
  await page.getByText('1 offen').click()
  await expect.poll(() => one(gh, 'c')?.status).toBe('done')
})

test('Heute: Schmerzort am Finger, Urteil und Ampel ohne Plan', async ({ page }) => {
  const tours = [1, 2, 3].map((n) => ({ ...lauf, id: `t${n}`, date: `2026-03-0${n}`, status: 'done', pain: { knee: 0 } }))
  const gh = await open(page, { [MONTH]: tours })
  await page.goto('/#/heute')
  await expect(page.locator('.verdict')).toContainText('Noch offen')
  await expect(page.locator('.lights')).toContainText('bisher ruhig bis 40 min')
  await page.getByRole('group', { name: 'Finger', exact: true }).getByRole('button', { name: 'anders' }).click()
  await page.getByRole('group', { name: 'Finger', exact: true }).getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: 'linke Hand' }).click()
  await page.getByRole('button', { name: 'Ringfinger, Grundglied (Ringband A2)' }).click()
  await expect(page.locator('.verdict')).toContainText('Heute locker')
  await expect(page.locator('.verdict')).toContainText('Finger 2/10')
  await page.clock.runFor(2000)
  await expect.poll(() => check(gh)).toMatchObject({ finger: 2, fingerSpot: { hand: 'L', finger: 'ring', joint: 'a2' } })
})

test('Wochenrückblick am Sonntagabend wird beim Sonntag gespeichert', async ({ page }) => {
  const gh = await open(page, { [MONTH]: [{ ...lauf, date: '2026-03-13', status: 'done' }] }, '2026-03-15T18:00:00+01:00')
  await page.goto('/#/heute')
  await expect(page.locator('.week-card')).toContainText('Deine Woche')
  await page.getByLabel('Bester Moment').fill('Erster schmerzfreier Lauf')
  await page.getByRole('group', { name: 'Nächste Woche' }).getByRole('button', { name: 'Etwas mehr' }).click()
  await expect(page.getByText('Nächste Woche: etwas mehr')).toBeVisible()
  await expect.poll(() => check(gh, '2026-03-15')).toMatchObject({ week: { next: 'more', best: 'Erster schmerzfreier Lauf' } })
})

test('Kraft: Aufwärmsätze zählen nicht, nach dem letzten Satz fragt die App nach der Reserve', async ({ page }) => {
  const kraft = { id: 'kraft', date: DAY, section: 'climbing', type: 'strength', status: 'planned', title: 'Kraft', exercises: [{ name: 'Bankdrücken', code: 'bench', sets: 1, reps: 5, load: '40 kg' }] }
  const gh = await open(page, { [MONTH]: [kraft] })
  await page.goto('/#/heute')
  await page.locator('.today-card').getByRole('button', { name: 'Starten' }).click()
  await page.getByRole('button', { name: 'Dazunehmen' }).click()
  await expect(page.getByText('Aufwärmsatz 1 von 2')).toBeVisible()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Satz fertig' }).click()
  await expect(page.getByText('Satz 1 von 1')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'kg' })).toHaveValue('40')
  await page.getByRole('button', { name: 'Satz fertig' }).click()
  await page.getByRole('group', { name: /Wie viele Wiederholungen/ }).getByRole('button', { name: '3+' }).click()
  await page.getByRole('button', { name: 'Training speichern' }).click()
  await expect.poll(() => one(gh, 'kraft')?.status).toBe('done')
  expect((one(gh, 'kraft')!.exercises as object[])[0]).toMatchObject({ sets: 1, rir: 3, warmup: [{ kg: 15, reps: 8 }, { kg: 32.5, reps: 3 }], setsDetail: [{ kg: 40, reps: 5 }] })
})

test('Timer: Antippen hält an, nach fünf Sekunden schrumpft das Bild', async ({ page }) => {
  await open(page)
  await page.goto('/#/routine/hips-knee-8')
  await page.getByRole('button', { name: /Start mit Timer/ }).click()
  const run = page.locator('.routine-run')
  await expect(run).toContainText(/noch \d+ min/)
  await page.clock.runFor(17_000)
  await expect(run).toHaveClass(/slim/)
  await run.locator('.hang-phase').click()
  await expect(page.getByRole('button', { name: 'Fortsetzen' })).toBeVisible()
  await expect(run).not.toHaveClass(/slim/)
  await run.locator('.hang-phase').click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
})

test('heller Modus gilt sofort und bleibt', async ({ page }) => {
  await open(page)
  await page.goto('/#/einstellungen/darstellung')
  await page.getByRole('button', { name: 'Hell', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('Inhaltsrichtlinie: Verbindungen zu fremden Adressen sind gesperrt', async ({ page }) => {
  await open(page)
  await page.goto('/#/heute')
  expect(await page.evaluate(() => fetch('https://example.com/').then(() => 'offen', () => 'gesperrt'))).toBe('gesperrt')
  const blocked = page.evaluate(() => new Promise((ok) => {
    document.addEventListener('securitypolicyviolation', (e) => ok(e.violatedDirective))
    void fetch('https://example.org/').catch(() => {})
  }))
  expect(await blocked).toContain('connect-src')
})
