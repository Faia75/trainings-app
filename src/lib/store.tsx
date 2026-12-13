import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ConflictError, createBackend, type Backend } from './backend'
import { monthKey, monthsBetween } from './dates'
import { TYPES, applyColors, applyGroupColors } from './categories'
import { DEFAULT_CONFIG, type AppConfig, type Session } from './types'

// Ablage im Daten-Repo:
//   sessions/YYYY-MM.json  eigene + geplante Einheiten (App und Claude schreiben hier)
//   strava/YYYY-MM.json    automatisch von der GitHub Action importiert (nur lesen)
//   config.json            Einstellungen

type Dir = 'sessions' | 'strava'
interface MonthFile {
  data: Session[]
  sha?: string
}
type Files = Record<Dir, Record<string, MonthFile>>

interface StoreValue {
  backend: Backend
  sessions: Session[]
  loading: boolean
  error: string | null
  config: AppConfig
  ensureRange: (from: string, to: string) => Promise<void>
  save: (s: Session, previous?: Session) => Promise<void>
  saveMany: (list: Session[], message: string) => Promise<void>
  remove: (s: Session) => Promise<void>
  reload: () => Promise<void>
  get: (id: string) => Session | undefined
  saveConfig: (c: AppConfig) => Promise<void>
}

const Ctx = createContext<StoreValue | null>(null)
const CACHE_KEY = 'ta-cache-v1'

const readCache = (): Files => {
  try {
    const v = localStorage.getItem(CACHE_KEY)
    if (v) return JSON.parse(v)
  } catch {
    /* ignore */
  }
  return { sessions: {}, strava: {} }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const backend = useMemo(() => createBackend(), [])
  const [files, setFiles] = useState<Files>(readCache)
  const filesRef = useRef(files)
  useEffect(() => {
    filesRef.current = files
  }, [files])
  const loaded = useRef(new Set<string>())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG)
  const configSha = useRef<string | undefined>(undefined)

  useEffect(() => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(files))
  }, [files])

  const setMonth = (dir: Dir, month: string, f: MonthFile) =>
    setFiles((prev) => ({ ...prev, [dir]: { ...prev[dir], [month]: f } }))

  const loadMonth = useCallback(
    async (dir: Dir, month: string) => {
      const r = await backend.read<Session[]>(`${dir}/${month}.json`)
      // Bereich immer aus der Kategorie ableiten (z.B. Mobilität gehört seit 13.12. zu "Mobilität & Physio")
      const fix = (l: Session[]) => l.map((s) => (TYPES[s.type] && s.type !== 'strength' && TYPES[s.type].section !== s.section ? { ...s, section: TYPES[s.type].section } : s))
      setMonth(dir, month, r ? { data: fix(r.data), sha: r.sha } : { data: [] })
    },
    [backend],
  )

  const ensureRange = useCallback(
    async (from: string, to: string) => {
      const months = monthsBetween(from, to).filter((m) => !loaded.current.has(m))
      if (!months.length) return
      months.forEach((m) => loaded.current.add(m))
      setLoading(true)
      try {
        await Promise.all(months.flatMap((m) => [loadMonth('sessions', m), loadMonth('strava', m)]))
        setError(null)
      } catch (e) {
        months.forEach((m) => loaded.current.delete(m))
        setError(String((e as Error).message ?? e))
      } finally {
        setLoading(false)
      }
    },
    [loadMonth],
  )

  const reload = useCallback(async () => {
    const months = [...loaded.current]
    loaded.current.clear()
    if (!months.length) return
    months.sort()
    await ensureRange(months[0] + '-01', months[months.length - 1] + '-01')
  }, [ensureRange])

  useEffect(() => {
    backend
      .read<AppConfig>('config.json')
      .then((r) => {
        if (r) {
          applyColors(r.data.colors)
          applyGroupColors(r.data.groupColors)
          setConfig({ ...DEFAULT_CONFIG, ...r.data })
          configSha.current = r.sha
        }
      })
      .catch(() => {})
  }, [backend])

  /** Ändert eine Monatsdatei; bei Versionskonflikt (anderes Gerät hat gespeichert) neu laden und nochmal. */
  const mutate = useCallback(
    async (month: string, fn: (list: Session[]) => Session[], message: string) => {
      const path = `sessions/${month}.json`
      let cur = filesRef.current.sessions[month]
      if (!cur || !loaded.current.has(month)) {
        const r = await backend.read<Session[]>(path)
        cur = r ? { data: r.data, sha: r.sha } : { data: [] }
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        const next = fn(cur.data)
        try {
          const sha = await backend.write(path, next, message, cur.sha)
          setMonth('sessions', month, { data: next, sha })
          return
        } catch (e) {
          if (!(e instanceof ConflictError)) throw e
          const r = await backend.read<Session[]>(path)
          cur = r ? { data: r.data, sha: r.sha } : { data: [] }
        }
      }
      throw new Error('Speichern fehlgeschlagen (Konflikt). Bitte neu laden.')
    },
    [backend],
  )

  const save = useCallback(
    async (s: Session, previous?: Session) => {
      const m = monthKey(s.date)
      if (previous && monthKey(previous.date) !== m) {
        await mutate(monthKey(previous.date), (l) => l.filter((x) => x.id !== s.id), `Verschiebe ${s.title}`)
      }
      await mutate(
        m,
        (l) => {
          const i = l.findIndex((x) => x.id === s.id)
          const next = [...l]
          if (i >= 0) next[i] = s
          else next.push(s)
          return next.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
        },
        `${previous ? 'Ändere' : 'Neu'}: ${s.date} ${s.title}`,
      )
    },
    [mutate],
  )

  /** Viele Einheiten auf einmal (ein Commit pro Monat), z.B. neuen Trainingsblock anlegen. */
  const saveMany = useCallback(
    async (list: Session[], message: string) => {
      const byMonth = new Map<string, Session[]>()
      for (const s of list) byMonth.set(monthKey(s.date), [...(byMonth.get(monthKey(s.date)) ?? []), s])
      for (const [m, items] of byMonth) {
        await mutate(
          m,
          (l) => {
            const ids = new Set(items.map((x) => x.id))
            return [...l.filter((x) => !ids.has(x.id)), ...items].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
          },
          message,
        )
      }
    },
    [mutate],
  )

  const remove = useCallback(
    async (s: Session) => {
      await mutate(monthKey(s.date), (l) => l.filter((x) => x.id !== s.id), `Lösche ${s.date} ${s.title}`)
    },
    [mutate],
  )

  const saveConfig = useCallback(
    async (c: AppConfig) => {
      configSha.current = await backend.write('config.json', c, 'Einstellungen', configSha.current)
      applyColors(c.colors)
      applyGroupColors(c.groupColors)
      setConfig(c)
    },
    [backend],
  )

  // Strava-Einträge, überschrieben von gleichnamigen Einträgen in sessions/ (z.B. ergänzte Notizen)
  const sessions = useMemo(() => {
    const byId = new Map<string, Session>()
    for (const f of Object.values(files.strava)) for (const s of f.data) byId.set(s.id, s)
    for (const f of Object.values(files.sessions)) for (const s of f.data) byId.set(s.id, s)
    return [...byId.values()].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  }, [files])

  const get = useCallback((id: string) => sessions.find((s) => s.id === id), [sessions])

  const value: StoreValue = { backend, sessions, loading, error, config, ensureRange, save, saveMany, remove, reload, get, saveConfig }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('StoreProvider fehlt')
  return v
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
