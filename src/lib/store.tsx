import { setCustomDevices } from './devices'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ConflictError, createBackend, type Backend } from './backend'
import { addDays, monthKey, monthsBetween, today } from './dates'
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
  /** Änderungen, die ohne Netz gespeichert wurden und noch nicht im Repo sind. */
  pending: number
  online: boolean
  /** Ausstehende Änderungen jetzt hochladen. */
  sync: () => Promise<void>
}

const Ctx = createContext<StoreValue | null>(null)
const CACHE_KEY = 'ta-cache-v1'
const CONFIG_KEY = 'ta-config-v1'
const CONFIG_PENDING_KEY = 'ta-config-pending'
const OUTBOX_KEY = 'ta-outbox-v1'

/** Eine noch nicht hochgeladene Änderung an einer Monatsdatei (sessions/YYYY-MM.json). */
interface Op {
  month: string
  upserts: Session[]
  deletes: string[]
  message: string
}

const sortSessions = (l: Session[]) => l.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
/** Idempotent: kann beliebig oft auf dieselbe Liste angewendet werden. */
const applyOp = (list: Session[], op: Op) => {
  const drop = new Set([...op.deletes, ...op.upserts.map((x) => x.id)])
  return sortSessions([...list.filter((x) => !drop.has(x.id)), ...op.upserts])
}
/** fetch wirft TypeError, wenn kein Netz da ist (Flugmodus, Funkloch). */
const isNetworkError = (e: unknown) => e instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine)

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    if (v) return JSON.parse(v) as T
  } catch {
    /* ignore */
  }
  return fallback
}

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
  const [config, setConfig] = useState<AppConfig>(() => {
    // Einstellungen vom letzten Mal (offline, oder bis GitHub geantwortet hat)
    const c = readJson<AppConfig | null>(CONFIG_PENDING_KEY, null) ?? readJson<AppConfig | null>(CONFIG_KEY, null)
    if (!c) return DEFAULT_CONFIG
    applyColors(c.colors)
    applyGroupColors(c.groupColors)
    return { ...DEFAULT_CONFIG, ...c }
  })
  setCustomDevices(config.devices) // eigene Crimpblöcke für Skizzen und Auswahl
  const configSha = useRef<string | undefined>(undefined)
  const [outbox, setOutboxState] = useState<Op[]>(() => readJson<Op[]>(OUTBOX_KEY, []))
  const outboxRef = useRef(outbox)
  const setOutbox = (fn: (o: Op[]) => Op[]) => {
    outboxRef.current = fn(outboxRef.current)
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(outboxRef.current))
    setOutboxState(outboxRef.current)
  }
  const [configPending, setConfigPending] = useState(() => !!localStorage.getItem(CONFIG_PENDING_KEY))
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(files))
  }, [files])

  const setMonth = (dir: Dir, month: string, f: MonthFile) =>
    setFiles((prev) => ({ ...prev, [dir]: { ...prev[dir], [month]: f } }))
  /** Lokale Änderung sofort anzeigen (sha bleibt, die Datei im Repo ist noch alt). */
  const applyLocal = (op: Op) =>
    setFiles((prev) => {
      const cur = prev.sessions[op.month]
      return { ...prev, sessions: { ...prev.sessions, [op.month]: { data: applyOp(cur?.data ?? [], op), sha: cur?.sha } } }
    })

  const loadMonth = useCallback(
    async (dir: Dir, month: string) => {
      const r = await backend.read<Session[]>(`${dir}/${month}.json`)
      // Bereich immer aus der Kategorie ableiten (z.B. Mobilität gehört seit 13.12. zu "Mobilität & Physio")
      const fix = (l: Session[]) => l.map((s) => (TYPES[s.type] && s.type !== 'strength' && TYPES[s.type].section !== s.section ? { ...s, section: TYPES[s.type].section } : s))
      let data = r ? fix(r.data) : []
      // Noch nicht hochgeladene Änderungen obendrauf, sonst verschwinden sie beim Neuladen
      if (dir === 'sessions') for (const op of outboxRef.current) if (op.month === month) data = applyOp(data, op)
      setMonth(dir, month, { data, sha: r?.sha })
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
        // Ohne Netz keine Fehlermeldung: die zwischengespeicherten Daten bleiben sichtbar, oben steht "offline"
        setError(isNetworkError(e) ? null : String((e as Error).message ?? e))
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
          configSha.current = r.sha
          localStorage.setItem(CONFIG_KEY, JSON.stringify(r.data))
          if (localStorage.getItem(CONFIG_PENDING_KEY)) return // lokale Änderung gewinnt, wird beim Sync hochgeladen
          applyColors(r.data.colors)
          applyGroupColors(r.data.groupColors)
          setConfig({ ...DEFAULT_CONFIG, ...r.data })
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

  const flushing = useRef(false)
  /** Lädt alle ausstehenden Änderungen hoch, ein Commit pro Monat. Bricht ohne Netz einfach ab. */
  const sync = useCallback(async () => {
    if (flushing.current || backend.kind !== 'github') return
    flushing.current = true
    try {
      while (outboxRef.current.length) {
        const month = outboxRef.current[0].month
        const ops = outboxRef.current.filter((o) => o.month === month)
        const message = ops.length === 1 ? ops[0].message : `Offline erfasst: ${ops.map((o) => o.message).join(' · ')}`.slice(0, 200)
        await mutate(month, (l) => ops.reduce(applyOp, l), message)
        setOutbox((o) => o.filter((x) => !ops.includes(x)))
      }
      const pc = readJson<AppConfig | null>(CONFIG_PENDING_KEY, null)
      if (pc) {
        const r = await backend.read<AppConfig>('config.json')
        configSha.current = await backend.write('config.json', pc, 'Einstellungen (offline geändert)', r?.sha)
        localStorage.setItem(CONFIG_KEY, JSON.stringify(pc))
        localStorage.removeItem(CONFIG_PENDING_KEY)
        setConfigPending(false)
      }
      setError(null)
    } catch (e) {
      if (!isNetworkError(e)) setError(`Sync: ${String((e as Error).message ?? e)}`)
    } finally {
      flushing.current = false
    }
  }, [backend, mutate])

  /** Speichert eine Änderung. Ohne Netz landet sie in der Warteschlange und wird später hochgeladen. */
  const commit = useCallback(
    async (ops: Op[]) => {
      if (backend.kind !== 'github') {
        for (const op of ops) await mutate(op.month, (l) => applyOp(l, op), op.message)
        return
      }
      ops.forEach(applyLocal)
      let i = 0
      // Liegt schon etwas in der Warteschlange, hinten anstellen, damit die Reihenfolge stimmt
      if (!outboxRef.current.length && navigator.onLine) {
        try {
          for (; i < ops.length; i++) await mutate(ops[i].month, (l) => applyOp(l, ops[i]), ops[i].message)
          return
        } catch (e) {
          if (!isNetworkError(e)) throw e
        }
      }
      const rest = ops.slice(i)
      setOutbox((o) => [...o, ...rest])
      if (navigator.onLine) void sync()
    },
    [backend, mutate, sync],
  )

  const save = useCallback(
    async (s: Session, previous?: Session) => {
      const m = monthKey(s.date)
      const ops: Op[] = []
      if (previous && monthKey(previous.date) !== m) ops.push({ month: monthKey(previous.date), upserts: [], deletes: [s.id], message: `Verschiebe ${s.title}` })
      ops.push({ month: m, upserts: [s], deletes: [], message: `${previous ? 'Ändere' : 'Neu'}: ${s.date} ${s.title}` })
      await commit(ops)
    },
    [commit],
  )

  /** Viele Einheiten auf einmal (ein Commit pro Monat), z.B. neuen Trainingsblock anlegen. */
  const saveMany = useCallback(
    async (list: Session[], message: string) => {
      const byMonth = new Map<string, Session[]>()
      for (const s of list) byMonth.set(monthKey(s.date), [...(byMonth.get(monthKey(s.date)) ?? []), s])
      await commit([...byMonth].map(([month, upserts]) => ({ month, upserts, deletes: [], message })))
    },
    [commit],
  )

  const remove = useCallback(
    async (s: Session) => {
      await commit([{ month: monthKey(s.date), upserts: [], deletes: [s.id], message: `Lösche ${s.date} ${s.title}` }])
    },
    [commit],
  )

  const saveConfig = useCallback(
    async (c: AppConfig) => {
      applyColors(c.colors)
      applyGroupColors(c.groupColors)
      setConfig(c)
      if (backend.kind === 'github' && (localStorage.getItem(CONFIG_PENDING_KEY) || !navigator.onLine)) {
        localStorage.setItem(CONFIG_PENDING_KEY, JSON.stringify(c))
        setConfigPending(true)
        return
      }
      try {
        configSha.current = await backend.write('config.json', c, 'Einstellungen', configSha.current)
        localStorage.setItem(CONFIG_KEY, JSON.stringify(c))
      } catch (e) {
        if (backend.kind !== 'github' || !isNetworkError(e)) throw e
        localStorage.setItem(CONFIG_PENDING_KEY, JSON.stringify(c))
        setConfigPending(true)
      }
    },
    [backend],
  )

  // Hochladen, sobald wieder Netz da ist, beim Start und wenn die App wieder in den Vordergrund kommt
  useEffect(() => {
    const up = () => {
      setOnline(true)
      void sync()
    }
    const down = () => setOnline(false)
    const vis = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void sync()
    }
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    document.addEventListener('visibilitychange', vis)
    if (navigator.onLine) void sync()
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [sync])

  // Laufenden und nächsten Monat immer laden, damit geplante Einheiten auch offline da sind
  useEffect(() => {
    void ensureRange(addDays(today(), -31), addDays(today(), 45))
  }, [ensureRange])

  // iOS meldet "online" nicht immer zuverlässig: solange etwas aussteht, jede Minute nochmal versuchen
  const pending = outbox.length + (configPending ? 1 : 0)
  useEffect(() => {
    if (!pending) return
    const t = setInterval(() => void sync(), 60_000)
    return () => clearInterval(t)
  }, [pending, sync])

  // Strava-Einträge, überschrieben von gleichnamigen Einträgen in sessions/ (z.B. ergänzte Notizen)
  const sessions = useMemo(() => {
    const byId = new Map<string, Session>()
    for (const f of Object.values(files.strava)) for (const s of f.data) byId.set(s.id, s)
    for (const f of Object.values(files.sessions)) for (const s of f.data) byId.set(s.id, s)
    return [...byId.values()].sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  }, [files])

  const get = useCallback((id: string) => sessions.find((s) => s.id === id), [sessions])

  const value: StoreValue = { backend, sessions, loading, error, config, ensureRange, save, saveMany, remove, reload, get, saveConfig, pending, online, sync }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('StoreProvider fehlt')
  return v
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
