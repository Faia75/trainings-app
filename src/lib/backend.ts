// Speicher-Backends: GitHub-Repo (Sync zwischen iPhone/iPad) oder lokal im Browser.

export interface Backend {
  kind: 'github' | 'local'
  /** Liest eine JSON-Datei. null, wenn es sie nicht gibt. */
  read<T>(path: string): Promise<{ data: T; sha?: string } | null>
  /** Schreibt eine JSON-Datei. sha = Version, die überschrieben wird (Konflikterkennung). */
  write(path: string, data: unknown, message: string, sha?: string): Promise<string | undefined>
  /** Versionsnummern (sha) aller Dateien in einer Abfrage. null, wenn der Speicher das nicht kann. */
  versions(): Promise<Map<string, string> | null>
  /** Pfade aller Dateien, für die Vollsicherung. */
  paths(): Promise<string[]>
  /** Dateinamen in einem Ordner. */
  list(dir: string): Promise<string[]>
  /** Startet einen Workflow im Daten-Repo über repository_dispatch. Fehlt, wenn der Speicher das nicht kann. */
  dispatch?(event: string): Promise<void>
}

export interface GithubSettings {
  owner: string
  repo: string
  token: string
  branch?: string
  expires?: string // Ablauf des Tokens, YYYY-MM-DD
}

export class ConflictError extends Error {}
/** Token abgelaufen, widerrufen oder ohne Rechte. */
export class AuthError extends Error {}

async function fail(r: Response): Promise<never> {
  const text = await r.text()
  if (r.status === 401 || (r.status === 403 && !/rate limit/i.test(text))) throw new AuthError('GitHub-Token abgelaufen oder ungültig')
  throw new Error(r.status >= 500 ? `GitHub ist gerade nicht erreichbar (${r.status})` : `GitHub ${r.status}: ${text}`)
}

const b64encode = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
const b64decode = (s: string) => {
  const bin = atob(s.replace(/\n/g, ''))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export class GithubBackend implements Backend {
  kind = 'github' as const
  private s: GithubSettings
  constructor(s: GithubSettings) {
    this.s = s
  }

  private url(path: string) {
    return `https://api.github.com/repos/${this.s.owner}/${this.s.repo}/contents/${path}`
  }

  private headers() {
    return {
      Authorization: `Bearer ${this.s.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    }
  }

  private ref() {
    return this.s.branch ? `?ref=${encodeURIComponent(this.s.branch)}` : ''
  }

  async read<T>(path: string) {
    // cache: 'no-store', damit Änderungen vom anderen Gerät sofort sichtbar sind
    const r = await fetch(this.url(path) + this.ref(), { headers: this.headers(), cache: 'no-store' })
    if (r.status === 404) return null
    if (!r.ok) await fail(r)
    const j = await r.json()
    let text: string
    if (j.content) text = b64decode(j.content)
    else {
      // Dateien > 1 MB liefert die API ohne Inhalt -> raw holen
      const raw = await fetch(this.url(path) + this.ref(), {
        headers: { ...this.headers(), Accept: 'application/vnd.github.raw+json' },
        cache: 'no-store',
      })
      if (!raw.ok) await fail(raw)
      text = await raw.text()
    }
    return { data: JSON.parse(text) as T, sha: j.sha as string }
  }

  async write(path: string, data: unknown, message: string, sha?: string) {
    const body: Record<string, unknown> = {
      message,
      content: b64encode(JSON.stringify(data, null, 2) + '\n'),
    }
    if (sha) body.sha = sha
    if (this.s.branch) body.branch = this.s.branch
    const r = await fetch(this.url(path), { method: 'PUT', headers: this.headers(), body: JSON.stringify(body) })
    if (r.status === 409 || r.status === 422) throw new ConflictError(await r.text())
    if (!r.ok) await fail(r)
    const j = await r.json()
    return j.content?.sha as string
  }

  async versions() {
    const ref = encodeURIComponent(this.s.branch ?? 'HEAD')
    const r = await fetch(`https://api.github.com/repos/${this.s.owner}/${this.s.repo}/git/trees/${ref}?recursive=1`, { headers: this.headers(), cache: 'no-store' })
    if (r.status === 401 || r.status === 403) await fail(r)
    if (!r.ok) return null
    const j = (await r.json()) as { truncated?: boolean; tree: { path: string; type: string; sha: string }[] }
    return j.truncated ? null : new Map(j.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]))
  }

  async paths() {
    const v = await this.versions()
    if (!v) throw new Error('Dateiliste nicht verfügbar')
    return [...v.keys()]
  }

  async list(dir: string) {
    const r = await fetch(this.url(dir) + this.ref(), { headers: this.headers(), cache: 'no-store' })
    if (r.status === 404) return []
    if (!r.ok) await fail(r)
    const j = (await r.json()) as { name: string; type: string }[]
    return j.filter((e) => e.type === 'file').map((e) => e.name)
  }

  /** Braucht nur «Contents: write», also dieselben Rechte wie das Speichern. */
  async dispatch(event: string) {
    const r = await fetch(`https://api.github.com/repos/${this.s.owner}/${this.s.repo}/dispatches`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ event_type: event }),
    })
    if (r.status === 403 || r.status === 404) throw new Error('Das Token darf den Abgleich nicht starten')
    if (!r.ok) await fail(r)
  }

  /** Prüft Token und Repo-Zugriff. */
  async check() {
    const r = await fetch(`https://api.github.com/repos/${this.s.owner}/${this.s.repo}`, { headers: this.headers() })
    if (!r.ok) throw new Error(r.status === 404 ? 'Repo nicht gefunden oder kein Zugriff' : `GitHub ${r.status}`)
    const j = await r.json()
    if (!j.permissions?.push) throw new Error('Token hat keine Schreibrechte auf das Repo')
  }
}

const LS_PREFIX = 'ta-file:'

export class LocalBackend implements Backend {
  kind = 'local' as const
  async read<T>(path: string) {
    const v = localStorage.getItem(LS_PREFIX + path)
    return v ? { data: JSON.parse(v) as T } : null
  }
  async write(path: string, data: unknown) {
    localStorage.setItem(LS_PREFIX + path, JSON.stringify(data))
    return undefined
  }
  async versions() {
    return null
  }
  async paths() {
    return Object.keys(localStorage).flatMap((k) => (k.startsWith(LS_PREFIX) ? [k.slice(LS_PREFIX.length)] : []))
  }
  async list(dir: string) {
    const out: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!
      if (k.startsWith(LS_PREFIX + dir + '/')) out.push(k.slice((LS_PREFIX + dir + '/').length))
    }
    return out
  }
}

const SETTINGS_KEY = 'ta-github'

export const loadGithubSettings = (): GithubSettings | null => {
  const v = localStorage.getItem(SETTINGS_KEY)
  return v ? JSON.parse(v) : null
}
export const saveGithubSettings = (s: GithubSettings | null) => {
  if (s) localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  else localStorage.removeItem(SETTINGS_KEY)
}

export const createBackend = (): Backend => {
  const s = loadGithubSettings()
  return s ? new GithubBackend(s) : new LocalBackend()
}
