import { setCustomDevices } from './devices'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AuthError, ConflictError, createBackend, type Backend } from './backend'
import { notePending } from './device'
import { kvDel, kvGet, kvSet } from './idb'
import { same, merge3, mergeEdit, setAt } from './merge'
import { originalDay } from './plan'
import { conflictKey, type Conflict } from './conflicts'
import { applyFileOps, applyOp, applyOps, curveFile, isFileOp, opPath, opsMessage, splitCurves, type Clash, type FileOp, type MonthOp, type Op } from './outbox'
import { checkFile, type DayCheck } from './readiness'
import { anyLive } from './live'
import { addDays, monthKey, monthsBetween, shortDate, today } from './dates'
import { applyColors, applyGroupColors, normalize } from './categories'
import { HEALTH_LOAD, healthFile, type HealthDay } from './health'
import { useExternalSync, type ExternalSync } from './external'
import { WATCH_FILE, type WatchStatus } from './watch'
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
  /** Token abgelaufen oder ungültig: Hinweis mit Link zu den Einstellungen. */
  authFailed: boolean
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
  /** Zeitpunkt des letzten erfolgreichen Abrufs (ms). */
  loadedAt: number | null
  /** Kraftkurven einer Einheit (eigene Datei, erst beim Öffnen geladen). */
  loadCurves: (id: string) => Promise<Record<string, number[]> | null>
  /** Tages-Check je Datum. */
  checks: Record<string, DayCheck>
  /** base = Stand, von dem aus geändert wurde; ohne Angabe der aktuelle. */
  saveCheck: (date: string, c: DayCheck, base?: DayCheck) => Promise<void>
  /** Angaben, die auf zwei Geräten verschieden geändert wurden. */
  conflicts: Conflict[]
  resolveConflict: (c: Conflict, takeOther: boolean) => Promise<void>
  /** Schlaf, Ruhepuls und HRV je Datum, von der Uhr. */
  health: Record<string, HealthDay>
  /** Letzter Abgleich mit intervals.icu, null = noch keiner. */
  watch: WatchStatus | null
  loadWatch: () => Promise<WatchStatus | null>
  /** Strava, Google-Kalender und Garmin abgleichen. */
  external: ExternalSync
}

const Ctx = createContext<StoreValue | null>(null)
const CACHE_KEY = 'ta-cache-v1'
const CONFIG_KEY = 'ta-config-v1'
const CONFIG_PENDING_KEY = 'ta-config-pending'
const OUTBOX_KEY = 'ta-outbox-v1'

/** fetch wirft TypeError, wenn kein Netz da ist (Flugmodus, Funkloch). */
const isNetworkError = (e: unknown) => (e instanceof TypeError && NETWORK_CODES.test(e.message)) || (typeof navigator !== 'undefined' && !navigator.onLine)

/** Noch nicht hochgeladene Einstellungen: base = Stand, von dem aus geändert wurde. */
interface PendingConfig {
  base: AppConfig | null
  mine: AppConfig
}
export interface Boot {
  files: Files
  config: AppConfig | null
  pendingConfig: PendingConfig | null
  outbox: Op[]
  checks: Record<string, DayCheck>
  health: Record<string, { sha: string; data: HealthDay }>
  conflicts: Conflict[]
}
const CHECKS_KEY = 'ta-checks-v1'
const HEALTH_KEY = 'ta-health-v1'
const CONFLICTS_KEY = 'ta-conflicts-v1'

/** Gespeicherten Stand vor dem ersten Zeichnen laden (auch Daten aus der Zeit vor IndexedDB). */
export async function loadBoot(): Promise<Boot> {
  const [files, config, pend, outbox, checks, health, conflicts] = await Promise.all([
    kvGet<Files>(CACHE_KEY),
    kvGet<AppConfig>(CONFIG_KEY),
    kvGet<PendingConfig | AppConfig>(CONFIG_PENDING_KEY),
    kvGet<Op[]>(OUTBOX_KEY),
    kvGet<Record<string, DayCheck>>(CHECKS_KEY),
    kvGet<Boot['health']>(HEALTH_KEY),
    kvGet<Conflict[]>(CONFLICTS_KEY),
  ])
  // Ungesendetes immer zeigen, auch wenn der Zwischenspeicher älter ist oder fehlt
  const shown: Files = { sessions: { ...files?.sessions }, strava: files?.strava ?? {} }
  for (const op of outbox ?? []) if (!isFileOp(op)) shown.sessions[op.month] = { ...shown.sessions[op.month], data: applyOp(shown.sessions[op.month]?.data ?? [], op) }
  // Früher lag hier die ganze Datei statt { base, mine }
  const pendingConfig = pend ? ('mine' in pend ? pend : { base: config ?? null, mine: pend }) : null
  return { files: shown, config: config ?? null, pendingConfig, outbox: outbox ?? [], checks: checks ?? {}, health: health ?? {}, conflicts: conflicts ?? [] }
}

const checkTitle = (day: string) => `Tages-Check ${shortDate(day)}`
const REFRESH_MS = 5 * 60_000
/** So lange sammelt die App nach einem Hochladen weitere Änderungen: Jedes Hochladen startet einen Abgleich bei GitHub. */
const GATHER_MS = 30_000
const gatherMs = () => Number(localStorage.getItem('ta-gather-ms') ?? GATHER_MS) // im Klicktest kürzer
const NETWORK_CODES = /failed to fetch|load failed|networkerror/i

/** Ergänzung zu einer Strava-Aktivität: nur speichern, was von Strava abweicht (Schmerz, RPE, Notiz …). */
const KEEP = new Set<string>(['id', 'date', 'section', 'type', 'status', 'title', 'source'])
function stravaDiff(s: Session, list?: Session[]): Session {
  const orig = list?.find((x) => x.id === s.id)
  if (!orig) return s
  return Object.fromEntries(Object.entries(s).filter(([k, v]) => KEEP.has(k) || !same(v, orig[k as keyof Session]))) as unknown as Session
}

export function StoreProvider({ children, boot }: { children: ReactNode; boot: Boot }) {
  const backend = useMemo(() => createBackend(), [])
  const [files, setFilesState] = useState<Files>(boot.files)
  const filesRef = useRef(files)
  /** filesRef gilt sofort, auch wenn zwei Änderungen direkt nacheinander kommen. */
  const setFiles = (fn: (f: Files) => Files) => {
    filesRef.current = fn(filesRef.current)
    setFilesState(filesRef.current)
  }
  /** Zuletzt auf diesem Gerät gespeicherter Stand je Einheit. */
  const ownWrites = useRef(new Map<string, Session>())
  const loaded = useRef(new Set<string>())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [authFailed, setAuthFailed] = useState(false)
  const [loadedAt, setLoadedAt] = useState<number | null>(null)
  /** Letzter bekannter Stand im Repo (für die Zusammenführung) und eigene, noch nicht hochgeladene Änderung. */
  const configBase = useRef<AppConfig | null>(boot.config)
  const configPend = useRef<PendingConfig | null>(boot.pendingConfig)
  const [config, setConfig] = useState<AppConfig>(() => {
    const c = boot.pendingConfig?.mine ?? boot.config
    if (!c) return DEFAULT_CONFIG
    applyColors(c.colors)
    applyGroupColors(c.groupColors)
    return { ...DEFAULT_CONFIG, ...c }
  })
  setCustomDevices(config.devices) // eigene Crimpblöcke für Skizzen und Auswahl
  const [outbox, setOutboxState] = useState<Op[]>(boot.outbox)
  const outboxRef = useRef(outbox)
  /** Aktualisiert die Warteschlange; das Promise ist erst fertig, wenn sie dauerhaft gespeichert ist. */
  const setOutbox = (fn: (o: Op[]) => Op[]) => {
    outboxRef.current = fn(outboxRef.current)
    setOutboxState(outboxRef.current)
    return kvSet(OUTBOX_KEY, outboxRef.current)
  }
  const [configPending, setConfigPending] = useState(!!boot.pendingConfig)
  const [checks, setChecks] = useState(boot.checks)
  const checksRef = useRef(checks)
  /** Zuletzt geladene Versionen von config.json und Tages-Check. */
  const configSha = useRef<string | undefined>(undefined)
  const checksSha = useRef<Record<string, string | undefined>>({})
  const [health, setHealth] = useState(boot.health)
  const healthRef = useRef(health)
  const [watch, setWatch] = useState<WatchStatus | null>(null)
  /** Letztes erfolgreiches Hochladen (ms). */
  const flushedAt = useRef(0)
  const [online, setOnline] = useState(() => navigator.onLine)

  // Zwischenspeicher gebündelt schreiben; ist kein Platz da, läuft die App ohne ihn weiter
  useEffect(() => {
    const t = setTimeout(() => void kvSet(CACHE_KEY, files).catch(() => {}), 300)
    return () => clearTimeout(t)
  }, [files])

  /** Fehler einheitlich melden: ohne Netz still, Token-Problem mit Hinweis, sonst Text. */
  const report = useCallback((e: unknown, prefix = '') => {
    if (e instanceof AuthError) return setAuthFailed(true)
    setError(isNetworkError(e) ? null : prefix + String((e as Error).message ?? e))
  }, [])

  const [conflicts, setConflictsState] = useState(boot.conflicts)
  const conflictsRef = useRef(conflicts)
  const setConflicts = (l: Conflict[]) => {
    conflictsRef.current = l
    setConflictsState(l)
    void kvSet(CONFLICTS_KEY, l).catch(() => {})
  }
  /** Merkt sich Widersprüche zwischen zwei Geräten. Die eigene Angabe gilt, bis die Frage beantwortet ist. */
  const clashIn = (kind: Conflict['kind'], title: (id: string) => string): Clash => (id, path, mine, other) => {
    const key = conflictKey(kind, id, path)
    const old = conflictsRef.current.find((c) => c.key === key)
    if (old && same(old.other, other) && same(old.mine, mine)) return
    setConflicts([...conflictsRef.current.filter((c) => c.key !== key), { key, kind, id, title: title(id), path, mine, other }])
  }
  const monthOps = (month: string) => outboxRef.current.filter((o): o is MonthOp => !isFileOp(o) && o.month === month)
  const sessionClash = (ops: MonthOp[]) => clashIn('session', (id) => ops.flatMap((o) => o.upserts).find((x) => x.id === id)?.title ?? 'Einheit')

  /** Änderungen aus der Warteschlange obendrauf, sonst verschwinden sie beim Neuladen. */
  const withPending = (month: string, data: Session[]) => applyOps(data, monthOps(month), sessionClash(monthOps(month)))
  const setMonth = (dir: Dir, month: string, f: MonthFile) =>
    setFiles((prev) => ({ ...prev, [dir]: { ...prev[dir], [month]: f } }))
  /** Lokale Änderung sofort anzeigen (sha bleibt, die Datei im Repo ist noch alt). */
  const applyLocal = (op: MonthOp) =>
    setFiles((prev) => {
      const cur = prev.sessions[op.month]
      return { ...prev, sessions: { ...prev.sessions, [op.month]: { data: applyOp(cur?.data ?? [], op), sha: cur?.sha } } }
    })

  /** Dateiliste mit Versionsnummern: eine Abfrage für alles, was gleichzeitig geladen wird. */
  const tree = useRef<{ at: number; list: Promise<Map<string, string> | null> } | null>(null)
  const versions = useCallback(() => {
    if (!tree.current || Date.now() - tree.current.at > 5000) tree.current = { at: Date.now(), list: backend.versions() }
    return tree.current.list
  }, [backend])

  const loadMonth = useCallback(
    async (dir: Dir, month: string) => {
      const path = `${dir}/${month}.json`
      const known = filesRef.current[dir][month]
      const tree = await versions()
      if (tree) {
        const sha = tree.get(path)
        if (sha && sha === known?.sha) return // unverändert seit dem letzten Laden
        if (!sha && !known?.sha) return setMonth(dir, month, { data: dir === 'sessions' ? withPending(month, known?.data ?? []) : [] })
      }
      const r = await backend.read<Session[]>(path)
      const read = r?.data ?? []
      const data = dir === 'sessions' ? withPending(month, read) : read
      setMonth(dir, month, { data, sha: r?.sha })
    },
    [backend, versions],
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
        setAuthFailed(false)
        setLoadedAt(Date.now())
      } catch (e) {
        months.forEach((m) => loaded.current.delete(m))
        // Ohne Netz keine Fehlermeldung: die zwischengespeicherten Daten bleiben sichtbar, oben steht "offline"
        report(e)
      } finally {
        setLoading(false)
      }
    },
    [loadMonth, report],
  )

  /** Einstellungen anzeigen: aktueller Stand im Repo plus eigene, noch nicht hochgeladene Änderungen. */
  const showConfig = useCallback((theirs: AppConfig) => {
    const p = configPend.current
    const c = { ...DEFAULT_CONFIG, ...((p ? merge3(p.base, p.mine, theirs) : theirs) as AppConfig) }
    applyColors(c.colors)
    applyGroupColors(c.groupColors)
    setConfig((cur) => (same(cur, c) ? cur : c))
  }, [])

  const loadConfig = useCallback(async () => {
    try {
      const sha = (await versions())?.get('config.json')
      if (sha && sha === configSha.current) return
      const r = await backend.read<AppConfig>('config.json')
      if (!r) return
      configSha.current = r.sha
      configBase.current = r.data
      void kvSet(CONFIG_KEY, r.data).catch(() => {})
      showConfig(r.data)
    } catch (e) {
      report(e)
    }
  }, [backend, versions, showConfig, report])

  const loadChecks = useCallback(async () => {
    try {
      const tree = await versions()
      // Im Januar auch das Vorjahr, damit Verlauf und wöchentliche Fragen nicht abreissen
      for (const path of new Set([checkFile(addDays(today(), -90)), checkFile(today())])) {
        const sha = tree?.get(path)
        if (tree && sha === checksSha.current[path]) continue // unverändert, oder es gibt noch keine Datei
        const r = await backend.read<Record<string, DayCheck>>(path)
        checksSha.current[path] = r?.sha
        const mine = outboxRef.current.filter((o): o is FileOp => isFileOp(o) && o.file === path)
        checksRef.current = { ...checksRef.current, ...(applyFileOps(r?.data ?? {}, mine, clashIn('check', checkTitle)) as Record<string, DayCheck>) }
        setChecks(checksRef.current)
      }
      void kvSet(CHECKS_KEY, checksRef.current).catch(() => {})
    } catch (e) {
      report(e)
    }
  }, [backend, versions, report])

  /** Schlaf und Ruhepuls der letzten Wochen (eine kleine Datei pro Tag, geschrieben von abgleich/intervals-sync.mjs). */
  const loadHealth = useCallback(async () => {
    try {
      const v = await versions()
      if (!v) return
      const from = addDays(today(), -HEALTH_LOAD)
      const old = healthRef.current
      const next: typeof old = {}
      const load: { path: string; date: string; sha: string }[] = []
      for (const [path, sha] of v) {
        const date = healthFile(path)
        if (!date || date < from) continue
        if (old[date]) next[date] = old[date]
        if (old[date]?.sha !== sha) load.push({ path, date, sha })
      }
      // Beim ersten Mal sind das viele kleine Dateien: höchstens acht gleichzeitig holen
      for (let i = 0; i < load.length; i += 8)
        await Promise.all(
          load.slice(i, i + 8).map(async ({ path, date, sha }) => {
            const r = await backend.read<HealthDay>(path)
            if (r) next[date] = { sha, data: r.data }
          }),
        )
      healthRef.current = next
      setHealth(next)
      void kvSet(HEALTH_KEY, next).catch(() => {})
    } catch (e) {
      report(e)
    }
  }, [backend, versions, report])

  const loadWatch = useCallback(async () => {
    try {
      const r = await backend.read<WatchStatus>(WATCH_FILE)
      setWatch(r?.data ?? null)
      return r?.data ?? null
    } catch (e) {
      report(e)
      return null
    }
  }, [backend, report])

  const reload = useCallback(async () => {
    const months = [...loaded.current]
    loaded.current.clear()
    tree.current = null
    void loadConfig()
    void loadChecks()
    void loadHealth()
    if (!months.length) months.push(monthKey(today()))
    months.sort()
    await ensureRange(months[0] + '-01', months[months.length - 1] + '-01')
  }, [ensureRange, loadConfig, loadChecks, loadHealth])

  useEffect(() => {
    void loadConfig()
    void loadChecks()
    void loadHealth()
  }, [loadConfig, loadChecks, loadHealth])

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
          // Inzwischen Dazugekommenes aus der Warteschlange nicht überdecken
          setMonth('sessions', month, { data: withPending(month, next), sha })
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

  /** Ändert Einträge in einer kleinen JSON-Datei (Kurven, Tages-Check). */
  const mutateFile = useCallback(
    async (path: string, ops: FileOp[], message: string) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = await backend.read<Record<string, unknown>>(path)
        const next = applyFileOps(r?.data ?? {}, ops, path.startsWith('checkins/') ? clashIn('check', checkTitle) : undefined)
        if (r && same(r.data, next)) return
        try {
          await backend.write(path, next, message, r?.sha)
          return
        } catch (e) {
          if (!(e instanceof ConflictError)) throw e
        }
      }
      throw new Error('Speichern fehlgeschlagen (Konflikt).')
    },
    [backend],
  )

  /** Lädt geänderte Einstellungen hoch: nur die eigenen Änderungen, zusammengeführt mit dem aktuellen Stand. */
  const flushConfig = useCallback(async () => {
    for (let attempt = 0; configPend.current && attempt < 4; attempt++) {
      const p = configPend.current
      const r = await backend.read<AppConfig>('config.json')
      const next = (r ? merge3(p.base, p.mine, r.data) : p.mine) as AppConfig
      try {
        if (!r || !same(next, r.data)) await backend.write('config.json', next, 'Einstellungen', r?.sha)
      } catch (e) {
        if (e instanceof ConflictError) continue
        throw e
      }
      configBase.current = next
      await kvSet(CONFIG_KEY, next).catch(() => {})
      if (configPend.current === p) {
        configPend.current = null
        await kvDel(CONFIG_PENDING_KEY)
        flushedAt.current = Date.now()
        setConfigPending(false)
      } else {
        // Während des Hochladens weiter geändert: der Rest baut auf dem neuen Stand auf
        configPend.current = { base: p.mine, mine: configPend.current!.mine }
        await kvSet(CONFIG_PENDING_KEY, configPend.current)
      }
      showConfig(next)
    }
    if (configPend.current) throw new Error('Einstellungen: Konflikt, neuer Versuch in einer Minute')
  }, [backend, showConfig])

  const flushing = useRef(false)
  const waiting = useRef(0)
  /** Lädt alle ausstehenden Änderungen hoch, ein Commit pro Datei. Bricht ohne Netz einfach ab. */
  const sync = useCallback(async () => {
    if (flushing.current || backend.kind !== 'github') return
    flushing.current = true
    try {
      while (outboxRef.current.length || configPend.current) {
        const first = outboxRef.current[0]
        if (!first) {
          await flushConfig()
          continue
        }
        const ops = outboxRef.current.filter((o) => opPath(o) === opPath(first))
        const message = opsMessage(ops)
        if (isFileOp(first)) await mutateFile(first.file, ops as FileOp[], message)
        else await mutate(first.month, (l) => applyOps(l, ops as MonthOp[], sessionClash(ops as MonthOp[])), message)
        await setOutbox((o) => o.filter((x) => !ops.includes(x)))
        flushedAt.current = Date.now()
      }
      setError(null)
      setAuthFailed(false)
    } catch (e) {
      report(e, 'Noch nicht hochgeladen, auf diesem Gerät gesichert: ')
    } finally {
      flushing.current = false
    }
  }, [backend, mutate, mutateFile, flushConfig, report])

  /** Gleich hochladen, oder kurz sammeln, wenn eben erst etwas hochging. */
  const syncSoon = useCallback(() => {
    if (!navigator.onLine || waiting.current) return
    const wait = flushedAt.current + gatherMs() - Date.now()
    if (wait <= 0) return void sync()
    waiting.current = window.setTimeout(() => {
      waiting.current = 0
      void sync()
    }, wait)
  }, [sync])

  /** Speichert zuerst in die Warteschlange auf dem Gerät und lädt dann hoch. */
  const commit = useCallback(
    async (ops: Op[]) => {
      if (backend.kind !== 'github') {
        for (const op of ops) {
          if (isFileOp(op)) await mutateFile(op.file, [op], op.message)
          else await mutate(op.month, (l) => applyOp(l, op), op.message)
        }
        return
      }
      await setOutbox((o) => [...o, ...ops])
      for (const op of ops) if (!isFileOp(op)) applyLocal(op)
      syncSoon()
    },
    [backend, mutate, mutateFile, syncSoon],
  )

  /** Kraftkurven in eine eigene Datei auslagern (auch auf dem Gerät, damit sie offline sichtbar bleiben). */
  const curveOps = useCallback((list: Session[]) => {
    const ops: Op[] = []
    const sessions = list.map((s) => {
      const { session, curves } = splitCurves(s)
      if (curves) {
        ops.push({ file: curveFile(s.id), set: curves, message: `Kraftkurven: ${s.date} ${s.title}` })
        void kvSet(`ta-curves:${s.id}`, curves).catch(() => {})
      }
      return session
    })
    return { ops, sessions }
  }, [])

  const loadCurves = useCallback(
    async (id: string) => {
      const local = await kvGet<Record<string, number[]>>(`ta-curves:${id}`)
      if (local) return local
      const r = await backend.read<Record<string, number[]>>(curveFile(id))
      if (r) void kvSet(`ta-curves:${id}`, r.data).catch(() => {})
      return r?.data ?? null
    },
    [backend],
  )

  const saveCheck = useCallback(
    async (date: string, c: DayCheck, base?: DayCheck) => {
      const from = base ?? checksRef.current[date] ?? {}
      c = (checksRef.current[date] ? mergeEdit(from, c, checksRef.current[date]) : c) as DayCheck
      checksRef.current = { ...checksRef.current, [date]: c }
      setChecks(checksRef.current)
      void kvSet(CHECKS_KEY, checksRef.current).catch(() => {})
      await commit([{ file: checkFile(date), set: { [date]: c }, base: { [date]: from }, message: `Tages-Check ${date}` }])
    },
    [commit],
  )

  /** Einheit so, wie sie in der Monatsdatei steht: ohne Kurven, Strava-Einträge nur mit den eigenen Ergänzungen. */
  const stored = (s: Session) => {
    const x = splitCurves(s).session
    return x.source === 'strava' ? stravaDiff(x, filesRef.current.strava[monthKey(x.date)]?.data) : x
  }
  /** Wovon ging diese Änderung aus? Eigene letzte Speicherung vor dem, was die Ansicht noch in der Hand hat. */
  const baseOf = (s: Session, previous?: Session): Pick<MonthOp, 'base' | 'seen'> => {
    const here = filesRef.current.sessions[monthKey(s.date)]?.data.find((x) => x.id === s.id)
    if (!here) return {}
    const base = previous && !same(here, ownWrites.current.get(s.id)) ? stored(previous) : here
    return { base: { [s.id]: base }, ...(same(base, here) ? {} : { seen: { [s.id]: here } }) }
  }
  const noteOwn = (l: Session[]) => {
    for (const s of l) {
      const here = filesRef.current.sessions[monthKey(s.date)]?.data.find((x) => x.id === s.id)
      if (here) ownWrites.current.set(s.id, here)
    }
  }

  const save = useCallback(
    async (raw: Session, previous?: Session) => {
      const { ops } = curveOps([raw])
      const s = { ...stored(raw) }
      // Verschobenes merkt sich den Tag, an dem es geplant war (Reha erscheint dort nicht nochmals)
      let prev = previous
      if (previous && previous.date !== s.date) {
        const day = originalDay(previous) ?? previous.date
        delete s.movedFrom
        if (s.date !== day && s.status !== 'done') s.movedFrom = day
        prev = { ...previous, movedFrom: filesRef.current.sessions[monthKey(previous.date)]?.data.find((x) => x.id === s.id)?.movedFrom }
      }
      const m = monthKey(s.date)
      if (previous && monthKey(previous.date) !== m) ops.push({ month: monthKey(previous.date), upserts: [], deletes: [s.id], message: `Verschiebe ${s.title}` })
      ops.push({ month: m, upserts: [s], deletes: [], message: `${previous ? 'Ändere' : 'Neu'}: ${s.date} ${s.title}`, ...baseOf(s, prev) })
      await commit(ops)
      noteOwn([s])
    },
    [commit, curveOps],
  )

  /** Viele Einheiten auf einmal (ein Commit pro Monat), z.B. neuen Trainingsblock anlegen. */
  const saveMany = useCallback(
    async (list: Session[], message: string) => {
      const byMonth = new Map<string, Session[]>()
      const { ops, sessions } = curveOps(list)
      for (const s of sessions) byMonth.set(monthKey(s.date), [...(byMonth.get(monthKey(s.date)) ?? []), s])
      await commit([
        ...ops,
        ...[...byMonth].map(([month, upserts]) => ({ month, upserts, deletes: [], message, base: Object.assign({}, ...upserts.map((s) => baseOf(s).base)) as Record<string, Session> })),
      ])
      noteOwn(sessions)
    },
    [commit, curveOps],
  )

  const resolveConflict = useCallback(
    async (c: Conflict, takeOther: boolean) => {
      setConflicts(conflictsRef.current.filter((x) => x.key !== c.key))
      if (!takeOther) return
      if (c.kind === 'check') {
        const cur = checksRef.current[c.id] ?? {}
        return saveCheck(c.id, setAt(cur, c.path, c.other), cur)
      }
      for (const f of Object.values(filesRef.current.sessions)) {
        const s = f.data.find((x) => x.id === c.id)
        if (s) return save(setAt(s, c.path, c.other), s)
      }
    },
    [save, saveCheck],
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
      if (backend.kind !== 'github') {
        await backend.write('config.json', c, 'Einstellungen')
        configBase.current = c
        return
      }
      configPend.current = { base: configPend.current ? configPend.current.base : configBase.current, mine: c }
      setConfigPending(true)
      await kvSet(CONFIG_PENDING_KEY, configPend.current)
      syncSoon()
    },
    [backend, syncSoon],
  )

  /** Nach dem Abgleich alles Neue zeigen, aber nicht mitten im Training. */
  const afterExternal = useCallback(async () => {
    await loadWatch()
    if (!anyLive()) await reload()
  }, [loadWatch, reload])
  const external = useExternalSync(backend, sync, afterExternal)

  const loadedAtRef = useRef(loadedAt)
  useEffect(() => {
    loadedAtRef.current = loadedAt
  }, [loadedAt])

  // Hochladen, sobald wieder Netz da ist, beim Start und wenn die App wieder in den Vordergrund kommt
  useEffect(() => {
    const up = () => {
      setOnline(true)
      void sync()
    }
    const down = () => setOnline(false)
    const vis = () => {
      if (!navigator.onLine) return
      void sync() // beim Weglegen sofort, nicht erst nach dem Sammeln
      if (document.visibilityState !== 'visible') return
      // Zurück aus dem Hintergrund: neue Pläne und Strava-Aktivitäten holen, aber nicht mitten im Training
      if (Date.now() - (loadedAtRef.current ?? 0) > REFRESH_MS && !anyLive()) void reload()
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
  }, [sync, reload])

  // Laufenden und nächsten Monat immer laden, damit geplante Einheiten auch offline da sind
  useEffect(() => {
    void ensureRange(addDays(today(), -31), addDays(today(), 45))
  }, [ensureRange])

  // iOS meldet "online" nicht immer zuverlässig: solange etwas aussteht, jede Minute nochmal versuchen
  const pending = outbox.length + (configPending ? 1 : 0)
  useEffect(() => {
    notePending(pending > 0)
    if (!pending) return
    const t = setInterval(() => void sync(), 60_000)
    return () => clearInterval(t)
  }, [pending, sync])

  // Strava-Einträge, überschrieben von gleichnamigen Einträgen in sessions/ (z.B. ergänzte Notizen)
  const sessions = useMemo(() => {
    const byId = new Map<string, Session>()
    for (const f of Object.values(files.strava)) for (const s of f.data) byId.set(s.id, s)
    for (const f of Object.values(files.sessions))
      for (const s of f.data) {
        // Ergänzter Strava-Eintrag (Schmerz, RPE, Notiz): Messwerte weiter aus Strava, z.B. später geladene Runden
        const st = byId.get(s.id)
        byId.set(s.id, st?.endurance ? { ...st, ...s, endurance: { ...st.endurance, ...s.endurance } } : s)
      }
    return [...byId.values()].map(normalize).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
  }, [files])

  const get = useCallback((id: string) => sessions.find((s) => s.id === id), [sessions])

  const healthDays = useMemo(() => Object.fromEntries(Object.entries(health).map(([d, h]) => [d, h.data])), [health])

  const value: StoreValue = { backend, sessions, loading, error, authFailed, config, ensureRange, save, saveMany, remove, reload, get, saveConfig, pending, online, sync, loadedAt, loadCurves, checks, saveCheck, health: healthDays, watch, loadWatch, external, conflicts, resolveConflict }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('StoreProvider fehlt')
  return v
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
