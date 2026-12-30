import { useEffect, useRef, useState } from 'react'
import { GithubBackend, loadGithubSettings, saveGithubSettings } from '../lib/backend'
import { downloadBackup } from '../lib/backup'
import { addDays, clockOf, dayLabel, toISO, today } from '../lib/dates'
import { TOKEN_DAYS, isPersisted } from '../lib/device'
import { compareBackup, createBackup, restoreBackup, type RestoreFile } from '../lib/fullBackup'
import { kvDel, wipeDevice } from '../lib/idb'
import { useStore } from '../lib/store'
import type { Session } from '../lib/types'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens'
const deviceName = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : 'Mac')

export function StorageSettings() {
  const { backend } = useStore()
  const cur = loadGithubSettings()
  const [owner, setOwner] = useState(cur?.owner ?? '')
  const [repo, setRepo] = useState(cur?.repo ?? 'trainings-daten')
  const [token, setToken] = useState(cur?.token ?? '')
  const [expires, setExpires] = useState(cur?.expires ?? '')
  const [msg, setMsg] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean>()
  useEffect(() => void isPersisted().then(setPersisted), [])
  const newToken = (v: string) => {
    setToken(v)
    // Ein neues Token gilt ab heute, wenn nichts anderes angegeben ist
    if (v !== cur?.token) setExpires(addDays(today(), TOKEN_DAYS))
  }
  const connect = async () => {
    setMsg('Prüfe Zugriff…')
    try {
      const s = { owner: owner.trim(), repo: repo.trim(), token: token.trim(), expires: expires || undefined }
      await new GithubBackend(s).check()
      saveGithubSettings(s)
      if (s.owner !== cur?.owner || s.repo !== cur?.repo) await Promise.all(['ta-cache-v1', 'ta-config-v1'].map(kvDel))
      location.reload()
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message)
    }
  }
  return (
    <section>
      <p className="muted">
        Aktuell: <strong>{backend.kind === 'github' ? `GitHub (${cur?.owner}/${cur?.repo})` : 'nur lokal auf diesem Gerät'}</strong>
      </p>
      {cur && <SyncStatus />}
      {persisted !== undefined && (
        <p className="hint">{persisted ? 'Dieses Gerät behält die Daten der App dauerhaft.' : 'Dieses Gerät darf die Daten der App bei wenig Speicher löschen. Leg die App auf den Home-Bildschirm und öffne sie von dort, dann bleiben sie.'}</p>
      )}
      <details open={!cur}>
        <summary>So erstellst du ein Token für dieses Gerät</summary>
        <ol className="steps-list">
          <li>
            Öffne <a href={`${TOKEN_URL}/new`} target="_blank" rel="noreferrer">github.com, neues Token</a>.
          </li>
          <li>Name: „Trainings-App {deviceName()}“. Jedes Gerät bekommt ein eigenes, dann kannst du ein verlorenes Gerät einzeln sperren.</li>
          <li>Ablauf: {TOKEN_DAYS} Tage. Die App erinnert dich zwei Wochen vorher.</li>
          <li>Repository access: nur „{repo || 'trainings-daten'}“.</li>
          <li>Permissions: nur „Contents: Read and write“. „Workflows“ lässt du weg, das Token käme sonst an deine Strava- und Kalender-Zugänge.</li>
        </ol>
      </details>
      <label>
        GitHub-Benutzer
        <input value={owner} onChange={(e) => setOwner(e.target.value)} autoCapitalize="off" />
      </label>
      <label>
        Daten-Repo
        <input value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="off" />
      </label>
      <label>
        Token
        <input type="password" value={token} onChange={(e) => newToken(e.target.value)} autoCapitalize="off" autoComplete="off" />
      </label>
      <label>
        Token gültig bis
        <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
      </label>
      <div className="actions">
        <button className="btn primary" onClick={connect} disabled={!owner || !repo || !token}>
          {cur ? 'Speichern' : 'Verbinden'}
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
      <SignOut connected={!!cur} />
      <details>
        <summary>Gerät verloren?</summary>
        <ol className="steps-list">
          <li>
            Öffne an einem anderen Gerät <a href={TOKEN_URL} target="_blank" rel="noreferrer">deine GitHub-Tokens</a>.
          </li>
          <li>Tippe auf das Token mit dem Namen des verlorenen Geräts und dann auf „Delete“. Es kommt damit sofort nicht mehr an deine Daten.</li>
          <li>Lösche das iPhone oder iPad über „Wo ist?“. Damit sind auch die Daten weg, die auf dem Gerät liegen.</li>
        </ol>
      </details>
    </section>
  )
}

function SignOut({ connected }: { connected: boolean }) {
  const { pending, sync } = useStore()
  const [ask, setAsk] = useState(false)
  const wipe = async () => {
    await wipeDevice()
    location.reload()
  }
  return (
    <div className="sign-out">
      <h3>Abmelden</h3>
      {connected && (
        <>
          <button
            className="btn"
            onClick={() => {
              saveGithubSettings(null)
              location.reload()
            }}
          >
            Nur trennen
          </button>
          <p className="hint">Entfernt das Token. Deine Trainingsdaten bleiben auf diesem Gerät liegen.</p>
        </>
      )}
      {!ask ? (
        <button className="btn danger" onClick={() => setAsk(true)}>
          Abmelden und alles löschen
        </button>
      ) : (
        <div className="card">
          <p>
            {pending > 0 ? (
              <b>
                {pending} {pending === 1 ? 'Änderung ist' : 'Änderungen sind'} noch nicht hochgeladen und {pending === 1 ? 'ginge' : 'gingen'} verloren.
              </b>
            ) : connected ? (
              'Token und alle Trainingsdaten verschwinden von diesem Gerät. Auf GitHub bleibt alles erhalten.'
            ) : (
              <b>Die Daten liegen nur auf diesem Gerät und sind danach endgültig weg. Mach vorher eine Sicherung.</b>
            )}
          </p>
          <div className="actions">
            {pending > 0 && connected && (
              <button className="btn primary" onClick={() => void sync()}>
                Zuerst hochladen
              </button>
            )}
            <button className="btn danger" onClick={() => void wipe()}>
              {pending > 0 ? 'Trotzdem löschen' : 'Ja, löschen'}
            </button>
            <button className="btn" onClick={() => setAsk(false)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      <p className="hint">Für ein Gerät, das du weitergibst oder nicht mehr brauchst.</p>
    </div>
  )
}

interface ServiceRun {
  at: string
  ok: boolean
  okAt?: string
  error?: string
}
const SERVICES = [
  ['strava', 'Strava, Aktivitäten holen'],
  ['upload', 'Strava, Einheiten hochladen'],
  ['kalender', 'Google-Kalender'],
  ['garmin', 'Garmin'],
] as const
const when = (iso?: string) => {
  if (!iso) return 'noch nie'
  const d = new Date(iso)
  const day = toISO(d)
  return `${day === today() ? 'heute' : day === addDays(today(), -1) ? 'gestern' : dayLabel(day)}, ${clockOf(d.getTime())}`
}

/** Letzter erfolgreicher Abgleich je Dienst. */
function SyncStatus() {
  const { backend } = useStore()
  const [status, setStatus] = useState<Record<string, ServiceRun> | null>(null)
  useEffect(() => {
    let alive = true
    backend
      .read<Record<string, ServiceRun>>('sync-status.json')
      .then((r) => alive && setStatus(r?.data ?? null))
      .catch(() => {})
    return () => void (alive = false)
  }, [backend])
  if (!status) return null
  return (
    <div className="card sync-status">
      <b>Zuletzt abgeglichen</b>
      <ul>
        {SERVICES.filter(([k]) => status[k]).map(([k, label]) => (
          <li key={k} className={status[k].ok ? '' : 'bad'}>
            <span>
              {status[k].ok ? '✓' : '⚠'} {label}
            </span>
            <span>{when(status[k].okAt)}</span>
            {!status[k].ok && <small>Letzter Versuch {when(status[k].at)}: {status[k].error}</small>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BackupSettings() {
  const { config } = useStore()
  return (
    <section>
      <FullBackup last={config.backupAt} />
      <Restore />
      <details>
        <summary>Nur Einheiten (JSON)</summary>
        <PlainExport />
      </details>
    </section>
  )
}

function FullBackup({ last }: { last?: string }) {
  const { backend, config, saveConfig, sync } = useStore()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [ready, setReady] = useState<{ file: File; files: number } | null>(null)
  const prepare = async () => {
    setBusy(true)
    setMsg('Dateien werden geladen …')
    try {
      await sync() // Wartendes zuerst hochladen, sonst fehlt es in der Sicherung
      const { blob, files } = await createBackup(backend, (n, of) => setMsg(`${n} von ${of} Dateien geladen`))
      setReady({ file: new File([blob], `trainings-sicherung-${today()}.zip`, { type: 'application/zip' }), files })
      setMsg('')
    } catch (e) {
      setMsg('Das hat nicht geklappt: ' + (e as Error).message)
    }
    setBusy(false)
  }
  // Eigener Tipp zum Ablegen: iOS öffnet das Teilen-Blatt nur direkt nach einer Berührung
  const store = async () => {
    if (!ready) return
    try {
      if (navigator.canShare?.({ files: [ready.file] }) && navigator.maxTouchPoints > 0) await navigator.share({ files: [ready.file] })
      else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(ready.file)
        a.download = ready.file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg('Das hat nicht geklappt: ' + (e as Error).message)
      return
    }
    await saveConfig({ ...config, backupAt: today() })
    setReady(null)
    setMsg('Gesichert. Leg die Datei an einen Ort ausserhalb von GitHub, zum Beispiel in iCloud Drive.')
  }
  return (
    <>
      <h3>Vollsicherung</h3>
      <p className="hint">
        Alles in einer ZIP-Datei: Einheiten, Strava, Kraftkurven, Tages-Check, Schlafwerte und Einstellungen. {last ? `Letzte Sicherung am ${dayLabel(last)}.` : 'Du hast noch keine gemacht.'} Die App erinnert dich einmal im Monat.
      </p>
      {ready ? (
        <button className="btn primary" onClick={() => void store()}>
          {ready.files} Dateien ablegen ({(ready.file.size / 1e6).toFixed(1)} MB)
        </button>
      ) : (
        <button className="btn primary" disabled={busy} onClick={() => void prepare()}>
          {busy ? 'Einen Moment …' : 'Sicherung erstellen'}
        </button>
      )}
      {msg && <p className="hint">{msg}</p>}
      <p className="hint">Die Datei ist nicht verschlüsselt und enthält deine Schmerz- und Schlafwerte. Gib sie nicht weiter.</p>
    </>
  )
}

function Restore() {
  const { backend, pending } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<RestoreFile[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const changed = files?.filter((f) => f.state === 'anders') ?? []
  const fresh = files?.filter((f) => f.state === 'neu') ?? []
  const open = async (f?: File) => {
    if (!f) return
    setBusy(true)
    setMsg('Sicherung wird verglichen …')
    try {
      setFiles(await compareBackup(backend, await f.arrayBuffer()))
      setMsg('')
    } catch (e) {
      setFiles(null)
      setMsg('Das hat nicht geklappt: ' + (e as Error).message)
    }
    setBusy(false)
  }
  const run = async (list: RestoreFile[]) => {
    setBusy(true)
    try {
      await restoreBackup(backend, list, (n) => setMsg(`${n} von ${list.length} Dateien zurückgespielt`))
      await Promise.all(['ta-cache-v1', 'ta-config-v1', 'ta-checks-v1', 'ta-health-v1'].map(kvDel))
      location.reload()
    } catch (e) {
      setMsg('Abgebrochen: ' + (e as Error).message + '. Wähle die Sicherung nochmals, dann geht es dort weiter.')
      setFiles(null)
      setBusy(false)
    }
  }
  return (
    <>
      <h3>Wiederherstellen</h3>
      <p className="hint">Wähle eine Vollsicherung. Du siehst zuerst, was sich ändert, und nichts wird gelöscht.</p>
      <input ref={input} type="file" accept=".zip,application/zip" aria-label="Sicherung wählen" disabled={busy || pending > 0} onChange={(e) => (void open(e.target.files?.[0]), (e.target.value = ''))} />
      {pending > 0 && <p className="hint">Lade zuerst die offenen Änderungen hoch.</p>}
      {files && (
        <div className="card restore">
          <b>
            {files.length} Dateien in der Sicherung
          </b>
          <p>
            {fresh.length} fehlen jetzt und kämen zurück. {changed.length} sind anders als jetzt. {files.length - fresh.length - changed.length} sind gleich.
          </p>
          {changed.length > 0 && (
            <details>
              <summary>Was ist anders?</summary>
              <ul>
                {changed.map((f) => (
                  <li key={f.name}>{f.name}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="actions">
            {fresh.length > 0 && (
              <button className="btn primary" disabled={busy} onClick={() => void run(fresh)}>
                Nur Fehlendes zurückholen
              </button>
            )}
            {changed.length > 0 && (
              <button className="btn danger" disabled={busy} onClick={() => void run([...fresh, ...changed])}>
                Alles auf den Stand der Sicherung
              </button>
            )}
            <button className="btn" disabled={busy} onClick={() => setFiles(null)}>
              Abbrechen
            </button>
          </div>
          {!fresh.length && !changed.length && <p className="hint">Es gibt nichts zurückzuholen.</p>}
        </div>
      )}
      {msg && <p className="hint">{msg}</p>}
    </>
  )
}

function PlainExport() {
  const { saveMany } = useStore()
  const [importText, setImportText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const importJson = async () => {
    try {
      const data = JSON.parse(importText) as Session[] | { sessions?: Session[] }
      const list = Array.isArray(data) ? data : data.sessions
      if (!Array.isArray(list)) throw new Error('Erwartet eine Liste von Einheiten')
      await saveMany(list, `Import: ${list.length} Einheiten`)
      setMsg(`${list.length} Einheiten importiert.`)
      setImportText('')
    } catch (e) {
      setMsg('Import fehlgeschlagen: ' + (e as Error).message)
    }
  }
  return (
    <>
      <div className="actions">
        <button className="btn" onClick={() => void downloadBackup()}>
          Export (JSON)
        </button>
      </div>
      <label>
        Import (Inhalt einer Exportdatei einfügen, übernimmt die Einheiten)
        <textarea rows={4} value={importText} onChange={(e) => setImportText(e.target.value)} />
      </label>
      <button className="btn small" onClick={importJson} disabled={!importText.trim()}>
        Importieren
      </button>
      {msg && <p className="hint">{msg}</p>}
    </>
  )
}
