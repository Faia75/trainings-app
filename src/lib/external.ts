// Externe Daten (Strava, Google-Kalender, Garmin) holt und sendet der Workflow «Abgleich» im Daten-Repo.
// Die App stösst ihn an, wartet auf sein Ergebnis und lädt danach die neuen Daten.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Backend } from './backend'
import { addDays, clockOf, dayLabel, toISO, today } from './dates'

export const STATUS_FILE = 'sync-status.json'
const EVENT = 'intervals-sync' // heisst aus alter Zeit so, startet den ganzen Abgleich
const POLL_MS = 5000
const WAIT_MS = 3 * 60_000

export interface ServiceRun {
  at: string // letzter Versuch
  ok: boolean
  okAt?: string // letzter ohne Fehler
  error?: string
}
export type ServiceStatus = Record<string, ServiceRun>

export const SERVICES = [
  ['strava', 'Strava, Aktivitäten holen'],
  ['upload', 'Strava, Einheiten hochladen'],
  ['kalender', 'Google-Kalender'],
  ['garmin', 'Garmin'],
] as const

export const runTime = (iso?: string) => {
  if (!iso) return 'noch nie'
  const d = new Date(iso)
  const day = toISO(d)
  return `${day === today() ? 'heute' : day === addDays(today(), -1) ? 'gestern' : dayLabel(day)}, ${clockOf(d.getTime())}`
}

/** Eine Zeile für die Übersicht der Einstellungen. */
export function statusLine(s: ServiceStatus | null): { text: string; bad: boolean } {
  const known = SERVICES.filter(([k]) => s?.[k])
  if (!s || !known.length) return { text: 'Noch nie synchronisiert.', bad: false }
  const failed = known.filter(([k]) => !s[k].ok)
  if (failed.length) return { text: `Fehler bei: ${failed.map(([, label]) => label).join('; ')}`, bad: true }
  return { text: `Zuletzt ${runTime(known.map(([k]) => s[k].at).sort().at(-1))}`, bad: false }
}

/** Zeitstempel aller Dienste: ändert er sich, ist ein Lauf fertig. */
const stamp = (s: ServiceStatus | null) => JSON.stringify(Object.values(s ?? {}).map((r) => r.at))

export interface ExternalSync {
  status: ServiceStatus | null
  busy: boolean
  msg: string
  load: () => Promise<ServiceStatus | null>
  start: () => Promise<void>
}

/** Lebt im Store, damit der Abgleich weiterläuft, wenn man die Einstellungen verlässt. */
export function useExternalSync(backend: Backend, upload: () => Promise<void>, done: () => Promise<unknown>): ExternalSync {
  const [status, setStatus] = useState<ServiceStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const running = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])

  const read = useCallback(async () => {
    const s = (await backend.read<ServiceStatus>(STATUS_FILE))?.data ?? null
    setStatus(s)
    return s
  }, [backend])
  const load = useCallback(() => read().catch(() => null), [read])

  const start = useCallback(async () => {
    if (running.current || !backend.dispatch) return
    running.current = true
    setBusy(true)
    setMsg('Das dauert etwa eine Minute. Du kannst die App weiter benutzen.')
    try {
      await upload() // Ungesendetes zuerst hochladen, sonst fehlt es im Abgleich
      const before = stamp(await read())
      await backend.dispatch(EVENT)
      const until = Date.now() + WAIT_MS
      while (alive.current && Date.now() < until) {
        await new Promise((ok) => setTimeout(ok, POLL_MS))
        const s = await load() // ein Funkloch beim Warten bricht nichts ab
        if (!s || stamp(s) === before) continue
        await done()
        setMsg(statusLine(s).bad ? '' : 'Fertig, die neuen Daten sind da.')
        return
      }
      setMsg('Noch kein Ergebnis. Sieh bei GitHub nach, ob der Abgleich läuft.')
    } catch (e) {
      setMsg(`Nicht gestartet: ${e instanceof TypeError ? 'keine Verbindung zu GitHub' : (e as Error).message}`)
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [backend, upload, read, load, done])

  return { status, busy, msg, load, start }
}
