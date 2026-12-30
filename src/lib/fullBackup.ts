// Vollsicherung: alle Datendateien des Repos als ZIP, und das Zurückspielen mit Vergleich vorher.
import type { Backend } from './backend'
import { addDays } from './dates'
import { same } from './merge'
import { unzip, zip } from './zip'

/** So oft erinnert «Heute» an eine neue Sicherung. */
export const BACKUP_DAYS = 30
export const backupDue = (last: string | undefined, day: string) => !last || last <= addDays(day, -BACKUP_DAYS)

const isData = (p: string) => /^(?!\.)[\w./%-]+\.json$/.test(p) && !p.split('/').some((x) => x.startsWith('.'))
/** Nur was die App selbst schreibt oder liest. Merkzettel der Abgleiche bleiben beim Zurückspielen unberührt. */
const KEEP_CURRENT = new Set(['strava-pushed.json', 'intervals-pushed.json', 'intervals-status.json', 'sync-status.json'])

async function pool<T, R>(list: T[], fn: (x: T) => Promise<R>, onStep?: (n: number) => void): Promise<R[]> {
  const out: R[] = []
  let done = 0
  for (let i = 0; i < list.length; i += 6) {
    out.push(...(await Promise.all(list.slice(i, i + 6).map(async (x) => {
      const r = await fn(x)
      onStep?.(++done)
      return r
    }))))
  }
  return out
}

export async function createBackup(backend: Backend, onStep: (n: number, of: number) => void): Promise<{ blob: Blob; files: number }> {
  const paths = (await backend.paths()).filter(isData).sort()
  if (!paths.length) throw new Error('Keine Daten gefunden')
  const files = await pool(
    paths,
    async (name) => {
      const r = await backend.read<unknown>(name)
      if (!r) throw new Error(`${name} fehlt`)
      return { name, text: JSON.stringify(r.data, null, 2) + '\n' }
    },
    (n) => onStep(n, paths.length),
  )
  return { blob: zip(files), files: files.length }
}

export interface RestoreFile {
  name: string
  data: unknown
  state: 'neu' | 'anders' | 'gleich'
  sha?: string
}
/** Vergleicht die Sicherung mit dem aktuellen Stand. Dateien, die nur im Repo sind, bleiben immer stehen. */
export async function compareBackup(backend: Backend, buf: ArrayBuffer): Promise<RestoreFile[]> {
  const files = (await unzip(buf)).map((f) => ({ ...f, name: f.name.replace(/^.*?(?=(sessions|strava|curves|checkins|health)\/|config\.json$)/, '') })).filter((f) => isData(f.name) && !KEEP_CURRENT.has(f.name))
  if (!files.some((f) => f.name === 'config.json' || f.name.startsWith('sessions/'))) throw new Error('Das ist keine Sicherung der Trainings-App')
  return pool(files, async ({ name, text }) => {
    const data = JSON.parse(text) as unknown
    const cur = await backend.read<unknown>(name)
    return { name, data, sha: cur?.sha, state: !cur ? 'neu' : same(cur.data, data) ? 'gleich' : 'anders' }
  })
}
export async function restoreBackup(backend: Backend, files: RestoreFile[], onStep: (n: number) => void) {
  let n = 0
  // Nacheinander: jede Datei ist ein Eintrag in der Git-Geschichte, der sich rückgängig machen lässt
  for (const f of files) {
    await backend.write(f.name, f.data, `Sicherung zurückgespielt: ${f.name}`, f.sha)
    onStep(++n)
  }
}
