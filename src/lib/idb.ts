// Gerätespeicher für Zwischenspeicher und Warteschlange: IndexedDB fasst viel mehr als localStorage (5 MB).
// Fällt auf localStorage zurück, wenn IndexedDB nicht verfügbar ist.
const DB = 'ta-db'
const STORE = 'kv'

let dbp: Promise<IDBDatabase> | null = null
const open = () =>
  (dbp ??= new Promise<IDBDatabase>((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB fehlt'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => {
      // iOS schliesst die Verbindung manchmal im Hintergrund: beim nächsten Zugriff neu öffnen
      r.result.onclose = () => (dbp = null)
      res(r.result)
    }
    r.onerror = () => rej(r.error)
  }).catch((e) => {
    dbp = null
    throw e
  }))

const run = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, retry = true): Promise<T> => {
  const db = await open()
  try {
    return await new Promise<T>((res, rej) => {
      const tx = db.transaction(STORE, mode)
      const r = fn(tx.objectStore(STORE))
      tx.oncomplete = () => res(r.result)
      tx.onerror = tx.onabort = () => rej(tx.error ?? r.error)
    })
  } catch (e) {
    // Verbindung tot (InvalidStateError): einmal neu öffnen
    if (retry && (e as Error)?.name === 'InvalidStateError') {
      dbp = null
      return run(mode, fn, false)
    }
    throw e
  }
}

const parse = <T,>(v: string | null): T | undefined => {
  try {
    return v ? (JSON.parse(v) as T) : undefined
  } catch {
    return undefined
  }
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const v = (await run('readonly', (s) => s.get(key))) as T | undefined
    if (v !== undefined) return v
  } catch {
    /* localStorage probieren */
  }
  return parse<T>(localStorage.getItem(key))
}

let wiped = false
/** Löscht alles, was die App auf diesem Gerät abgelegt hat. Danach wird nichts mehr geschrieben, bis die Seite neu lädt. */
export async function wipeDevice() {
  wiped = true
  try {
    await run('readwrite', (s) => s.clear())
  } catch {
    /* IndexedDB nicht verfügbar */
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('ta-')) localStorage.removeItem(k)
}

/** Speichert dauerhaft; wirft nur, wenn weder IndexedDB noch localStorage den Wert aufnehmen. */
export async function kvSet(key: string, value: unknown) {
  if (wiped) return
  try {
    await run('readwrite', (s) => s.put(value, key))
  } catch {
    localStorage.setItem(key, JSON.stringify(value))
    return
  }
  localStorage.removeItem(key) // alte Kopie aus der Zeit vor IndexedDB
}

export async function kvDel(key: string) {
  localStorage.removeItem(key)
  try {
    await run('readwrite', (s) => s.delete(key))
  } catch {
    /* nichts gespeichert */
  }
}

/** localStorage-Schreiben, das bei vollem Speicher nie die App abstürzen lässt. */
export function safeSet(key: string, value: string): boolean {
  if (wiped) return false
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
