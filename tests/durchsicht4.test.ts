// Vierte Durchsicht: Sicherung, Tagesurteil, Schmerzort, Abstieg, Reserve, Aufwärmen, Wochenrückblick.
import { deflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import type { Backend } from '../src/lib/backend'
import { asksStart, downPattern } from '../src/lib/descent'
import { exerciseSteps } from '../src/lib/exerciseLog'
import { backupDue, compareBackup, createBackup, restoreBackup } from '../src/lib/fullBackup'
import { vitalTrend, type HealthDay } from '../src/lib/health'
import { answersOf, dueQuestions } from '../src/lib/injuries'
import { lastingPain, lastSpot, type FingerSpot } from '../src/lib/pain'
import { addDays } from '../src/lib/dates'
import type { AppConfig, Injury, Session } from '../src/lib/types'
import { dayVerdict, sportLights } from '../src/lib/verdict'
import { reviewDay, weekFacts } from '../src/lib/weekReview'
import { kgFromName, liveItems, shortName, suggestWarmup } from '../src/lib/workout'
import { crc32, unzip, zip } from '../src/lib/zip'

const DAY = '2026-03-10'
const cfg = { hrEasyMax: 150 } as AppConfig
const ses = (o: Partial<Session>): Session => ({ id: String(Math.random()), date: DAY, section: 'climbing', type: 'boulder', status: 'done', title: 'x', ...o }) as Session
const ok = { sleep: 1, tired: 1, finger: 0, knee: 0 } as const

/** Speicher im Test, wie das Daten-Repo. */
function repo(files: Record<string, unknown>) {
  const writes: string[] = []
  const b = {
    paths: async () => Object.keys(files),
    read: async (p: string) => (p in files ? { data: structuredClone(files[p]), sha: 's' } : null),
    write: async (p: string, d: unknown) => ((files[p] = d), writes.push(p), 's2'),
  } as unknown as Backend
  return { b, files, writes }
}

test('ZIP: schreiben, lesen, Umlaute, beschädigte und komprimierte Dateien', async () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  const blob = zip([{ name: 'config.json', text: '{"a":"Grüezi"}' }, { name: 'curves/ä.json', text: '[]' }])
  const buf = await blob.arrayBuffer()
  expect(await unzip(buf)).toEqual([{ name: 'config.json', text: '{"a":"Grüezi"}' }, { name: 'curves/ä.json', text: '[]' }])
  const broken = new Uint8Array(buf.slice(0))
  broken[42] ^= 1
  await expect(unzip(broken.buffer)).rejects.toThrow('beschädigt')
  await expect(unzip(new ArrayBuffer(50))).rejects.toThrow('keine ZIP-Datei')

  // Am Mac neu gepackt: komprimiert
  const text = 'x'.repeat(500)
  const data = deflateRawSync(text)
  const plain = new Uint8Array(await zip([{ name: 'a.json', text }]).arrayBuffer())
  const head = plain.slice(0, 36)
  const tail = plain.slice(36 + 500)
  const packed = new Uint8Array([...head, ...data, ...tail])
  const v = new DataView(packed.buffer)
  const c = 36 + data.length
  v.setUint16(c + 10, 8, true)
  v.setUint32(c + 20, data.length, true)
  v.setUint32(packed.length - 22 + 16, c, true)
  expect(await unzip(packed.buffer)).toEqual([{ name: 'a.json', text }])
})

test('Vollsicherung: alles drin ausser Fremdem, Zurückspielen zeigt neu, anders und gleich', async () => {
  const src = repo({ 'config.json': { a: 1 }, 'sessions/2026-03.json': [1], 'curves/x.json': {}, 'strava-pushed.json': { x: 1 }, 'README.md': 'nein', '.github/x.json': {} })
  const { blob, files } = await createBackup(src.b, () => {})
  expect(files).toBe(4)
  const dst = repo({ 'config.json': { a: 2 }, 'curves/x.json': {}, 'sessions/2026-04.json': [9] })
  const list = await compareBackup(dst.b, await blob.arrayBuffer())
  expect(Object.fromEntries(list.map((f) => [f.name, f.state]))).toEqual({ 'config.json': 'anders', 'sessions/2026-03.json': 'neu', 'curves/x.json': 'gleich' })
  await restoreBackup(dst.b, list.filter((f) => f.state === 'neu'), () => {})
  expect(dst.writes).toEqual(['sessions/2026-03.json'])
  expect(dst.files['sessions/2026-04.json']).toEqual([9])
  await expect(compareBackup(dst.b, await zip([{ name: 'foto.json', text: '{}' }]).arrayBuffer())).rejects.toThrow('keine Sicherung')
  expect([backupDue(undefined, DAY), backupDue('2026-03-01', DAY), backupDue('2026-02-08', DAY)]).toEqual([true, false, true])
})

test('Tagesurteil: Schmerz zuerst, Schlaf und Müdigkeit danach, höchstens drei Gründe', () => {
  const v = (c: object, vit: Record<string, HealthDay> = {}) => dayVerdict(DAY, { ...ok, ...c }, vit, [], cfg)
  expect(v({}).level).toBe('normal')
  expect(v({ knee: 3 })).toMatchObject({ level: 'easy', reasons: ['Knie 3/10'] })
  expect(v({ knee: 5 })).toMatchObject({ level: 'rest', title: 'Pause für die Beine' })
  expect(v({ sharp: true, finger: 1 })).toMatchObject({ level: 'rest', title: 'Pause für Finger und Arme' })
  expect(v({ finger: 4, knee: 6 }).title).toBe('Pause')
  expect(v({ sleep: 3, tired: 3, finger: 2, knee: 3 }).reasons).toHaveLength(3)
  expect(v({ tired: 2 }).level).toBe('normal')
  expect(dayVerdict(DAY, {}, {}, [], cfg).level).toBeUndefined()
  expect(dayVerdict(DAY, { knee: 6 }, {}, [], cfg).level).toBe('rest') // Schmerz zählt auch bei unvollständigem Check
})

test('HRV zählt nur als Verlauf und nie allein', () => {
  const days = (now: number, base: number, n = 28) => Object.fromEntries([...Array.from({ length: 7 }, (_, i) => [addDays(DAY, -i), { hrv: now }]), ...Array.from({ length: n }, (_, i) => [addDays(DAY, -7 - i), { hrv: base + (i % 3) }])])
  expect(vitalTrend(DAY, days(50, 60)).low).toBe(true)
  expect(vitalTrend(DAY, days(60, 60)).low).toBe(false)
  expect(vitalTrend(DAY, { ...days(60, 60), [DAY]: { hrv: 20 } }).low).toBe(false) // ein Ausreisser reicht nicht
  expect(vitalTrend(DAY, days(50, 60, 3))).toEqual({ low: false, text: 'HRV und Ruhepuls: noch kein Vergleich' })
  expect(dayVerdict(DAY, ok, days(50, 60), [], cfg).level).toBe('normal')
  expect(dayVerdict(DAY, { ...ok, tired: 2 }, days(50, 60), [], cfg).level).toBe('easy')
})

test('Ampel je Sportart: ruhig, reagiert, heute nicht', () => {
  const run = (n: number, min: number, knee: number) => ses({ date: addDays(DAY, -n), section: 'endurance', type: 'run', durationMin: min, pain: { knee } })
  const calm = [run(3, 40, 0), run(6, 50, 1), run(9, 45, 0)]
  expect(sportLights(DAY, ok, calm, {}, cfg)).toEqual([{ type: 'run', color: 'green', text: 'bisher ruhig bis 50 min' }])
  expect(sportLights(DAY, ok, [...calm, run(12, 70, 4)], {}, cfg)[0]).toMatchObject({ color: 'amber', text: 'Knie reagierte bisher ab 1 h 10' })
  expect(sportLights(DAY, { ...ok, knee: 4 }, calm, {}, cfg)[0].color).toBe('red')
  expect(sportLights(DAY, ok, [run(3, 40, 0)], {}, cfg)[0].color).toBe('none')
})

test('Treppenfrage übernimmt den Wert aus dem Tages-Check', () => {
  const q = { id: 'knie-treppe', text: 'Schmerz beim Treppe hinuntergehen', kind: 'scale', every: 'week' } as const
  const i = { id: 'k', name: 'Knie', part: 'knee', since: '2026-01-01', exercises: [], questions: [q] } as Injury
  expect(dueQuestions(i, {}, DAY)).toEqual([])
  expect(dueQuestions({ ...i, part: 'ankle' }, {}, DAY)).toHaveLength(1)
  expect(answersOf(q, { [DAY]: { knee: 2 }, '2026-03-01': { knee: 5, answers: { 'knie-treppe': 4 } } }, 'knee').map((a) => a.value)).toEqual([4, 2])
})

test('Schmerzort: gemerkt, und nach über einer Woche als Verletzung vorgeschlagen', () => {
  const spot: FingerSpot = { hand: 'R', finger: 'ring', joint: 'a2' }
  const at = (l: number[], s = spot) => Object.fromEntries(l.map((n) => [addDays(DAY, -n), { finger: 2, fingerSpot: s }]))
  expect(lastSpot(at([3]), DAY, 'fingerSpot')).toEqual(spot)
  expect(lastSpot(at([20]), DAY, 'fingerSpot')).toBeUndefined()
  expect(lastingPain(at([0, 4, 8]), DAY)).toEqual([{ part: 'finger', since: addDays(DAY, -8), name: 'Ringfinger rechts' }])
  expect(lastingPain(at([0, 2, 5]), DAY)).toEqual([])
  expect(lastingPain({ ...at([0, 9, 10]), ...Object.fromEntries([3, 4].map((n) => [addDays(DAY, -n), { finger: 0 }])) }, DAY)).toEqual([])
  expect(lastingPain({ ...at([0]), ...at([4, 8], { ...spot, hand: 'L' }) }, DAY)).toEqual([])
})

test('Abstieg: Frage nach dem Beginn nur bei Schmerz, Muster aus den Metern bergab', () => {
  const tour = (n: number, downM: number, knee: number, start?: 'down') => ses({ date: addDays(DAY, -n), section: 'endurance', type: 'hike', durationMin: 200, endurance: { downM }, pain: { knee, ...(start ? { start } : {}) } })
  expect(asksStart(tour(1, 900, 0), 'knee', {})).toBe(false)
  expect(asksStart(tour(1, 900, 0), 'knee', { h1: 2 })).toBe(true)
  expect(asksStart(tour(1, 900, 2, 'down'), 'knee', {})).toBe(false)
  const p = downPattern([tour(1, 500, 0), tour(2, 800, 1), tour(3, 1200, 4, 'down'), tour(4, 1500, 5, 'down')], {}, 'knee', 3, '2026-01-01')
  expect(p).toMatchObject({ n: 4, calm: 800, react: 1200, starts: { up: 0, down: 2, after: 0 } })
})

test('Reserve: 3+ heisst mehr Gewicht, 0 heisst bleiben, Beine bleiben vorsichtig', () => {
  const ex = (code: string, name: string, rir?: number) => ({ code, name, sets: 3, reps: 5, load: '40 kg', done: true, setsDetail: Array.from({ length: 3 }, () => ({ kg: 40, reps: 5 })), rir })
  const step = (code: string, name: string, rir?: number) => {
    const done = ses({ type: 'strength', date: addDays(DAY, -3), exercises: [ex(code, name, rir)], pain: { elbow: 0, finger: 0, knee: 0 } })
    return exerciseSteps([ses({ type: 'strength', status: 'planned', exercises: [{ ...ex(code, name), done: undefined }] })], [done])[0]
  }
  expect(step('bench', 'Bankdrücken', 3)).toMatchObject({ change: 'up', next: { kg: 42.5, reps: 5 } })
  expect(step('bench', 'Bankdrücken', 0).change).toBe('same')
  expect(step('bench', 'Bankdrücken').change).toBe('same')
  expect(step('squat', 'Kniebeuge', 3).change).toBe('same')
})

test('Aufwärmsätze nur vor der ersten schweren Übung, Gewicht aus dem Namen', () => {
  const s = ses({ type: 'strength', status: 'planned', exercises: [{ name: 'Bankdrücken', code: 'bench', sets: 3, reps: 5, load: '60 kg' }, { name: 'Schulterdrücken', sets: 3, reps: 5, load: '40 kg' }, { name: 'Medizinballstoss 2 kg', sets: 3, reps: 5 }] })
  const items = liveItems(s, [])
  expect(suggestWarmup(items, 0).map((x) => [x.kg, x.reps])).toEqual([[25, 8], [35, 5], [47.5, 3]])
  expect(suggestWarmup(items, 1)).toEqual([])
  expect(suggestWarmup([{ ...items[0], noWarm: true }], 0)).toEqual([])
  expect(items[2].sets[0].kg).toBe(2)
  expect([kgFromName('Hantel 7,5 kg'), kgFromName('Plank'), shortName('Medizinballstoss 2 kg'), shortName('Plank')]).toEqual([7.5, undefined, 'Medizinballstoss', 'Plank'])
})

test('Wochenrückblick: ab Sonntag 17 Uhr bis Montagabend', () => {
  expect([reviewDay('2026-03-15', 16), reviewDay('2026-03-15', 17), reviewDay('2026-03-16', 9), reviewDay('2026-03-17', 9)]).toEqual([undefined, '2026-03-15', '2026-03-15', undefined])
  const f = weekFacts('2026-03-15', [ses({ date: '2026-03-12', planId: 'b', durationMin: 60, problems: [{ grade: '6a', sent: true }, { grade: '6c', sent: true }, { grade: '7a', sent: false }] }), ses({ date: '2026-03-13', type: 'run', section: 'endurance', durationMin: 30 })], { '2026-03-12': { knee: 1 }, '2026-03-05': { knee: 3 } }, cfg)
  expect(f).toMatchObject({ planned: 1, done: 1, extra: 1, min: 90, best: '6c geschafft', knee: 'Ø 1/10, besser als letzte Woche' })
})
