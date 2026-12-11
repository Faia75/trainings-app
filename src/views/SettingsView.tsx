import { useState } from 'react'
import { GithubBackend, loadGithubSettings, saveGithubSettings } from '../lib/backend'
import { bluetoothAvailable } from '../lib/progressor'
import { useStore } from '../lib/store'
import type { Session } from '../lib/types'

export function SettingsView() {
  const { backend, config, saveConfig, sessions, save } = useStore()
  const cur = loadGithubSettings()
  const [owner, setOwner] = useState(cur?.owner ?? 'Faia75')
  const [repo, setRepo] = useState(cur?.repo ?? 'trainings-daten')
  const [token, setToken] = useState(cur?.token ?? '')
  const [msg, setMsg] = useState<string | null>(null)
  const [hr, setHr] = useState(config.hrEasyMax)
  const [importText, setImportText] = useState('')

  const connect = async () => {
    setMsg('Prüfe Zugriff…')
    try {
      const s = { owner: owner.trim(), repo: repo.trim(), token: token.trim() }
      await new GithubBackend(s).check()
      saveGithubSettings(s)
      localStorage.removeItem('ta-cache-v1')
      location.reload()
    } catch (e) {
      setMsg('Fehler: ' + (e as Error).message)
    }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(sessions.filter((s) => s.source !== 'strava'), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `training-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  }

  const importJson = async () => {
    try {
      const list = JSON.parse(importText) as Session[]
      if (!Array.isArray(list)) throw new Error('Erwartet eine Liste von Einheiten')
      for (const s of list) await save(s)
      setMsg(`${list.length} Einheiten importiert.`)
      setImportText('')
    } catch (e) {
      setMsg('Import fehlgeschlagen: ' + (e as Error).message)
    }
  }

  return (
    <div className="page form">
      <h2>Einstellungen</h2>

      <section>
        <h3>Datenspeicher</h3>
        <p className="muted">
          Aktuell: <strong>{backend.kind === 'github' ? `GitHub (${cur?.owner}/${cur?.repo})` : 'nur lokal auf diesem Gerät'}</strong>
        </p>
        <p className="hint">
          Für Sync zwischen iPhone und iPad: GitHub-Token mit Schreibzugriff auf das Daten-Repo erstellen (github.com → Settings →
          Developer settings → Fine-grained tokens → nur Repo „trainings-daten“, Berechtigung „Contents: Read and write“).
        </p>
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
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoCapitalize="off" autoComplete="off" />
        </label>
        <div className="actions">
          <button className="btn primary" onClick={connect} disabled={!owner || !repo || !token}>
            Verbinden
          </button>
          {cur && (
            <button
              className="btn"
              onClick={() => {
                saveGithubSettings(null)
                location.reload()
              }}
            >
              Trennen (lokal weiter)
            </button>
          )}
        </div>
      </section>

      <section>
        <h3>Ausdauer</h3>
        <label>
          Puls-Grenze locker (Ø Puls bis …)
          <input type="number" inputMode="numeric" value={hr} onChange={(e) => setHr(Number(e.target.value))} />
        </label>
        <button className="btn small" onClick={() => saveConfig({ ...config, hrEasyMax: hr }).then(() => setMsg('Gespeichert.'))}>
          Speichern
        </button>
      </section>

      <section>
        <h3>Tindeq Progressor</h3>
        <p className="muted">
          Bluetooth in diesem Browser: <strong>{bluetoothAvailable() ? 'verfügbar ✓' : 'nicht verfügbar'}</strong>
          {!bluetoothAvailable() && ' – auf iPhone/iPad die App in der Bluefy-App öffnen.'}
        </p>
      </section>

      <section>
        <h3>Sicherung</h3>
        <div className="actions">
          <button className="btn" onClick={exportJson}>
            Export (JSON)
          </button>
        </div>
        <label>
          Import (JSON-Liste von Einheiten einfügen)
          <textarea rows={4} value={importText} onChange={(e) => setImportText(e.target.value)} />
        </label>
        <button className="btn small" onClick={importJson} disabled={!importText.trim()}>
          Importieren
        </button>
      </section>
      {msg && <p className="hint">{msg}</p>}
    </div>
  )
}
