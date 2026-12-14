import { useRef, useState } from 'react'
import { GithubBackend, loadGithubSettings, saveGithubSettings } from '../lib/backend'
import { bluetoothAvailable } from '../lib/progressor'
import { useStore } from '../lib/store'
import { GymSettings } from './GymSettings'
import type { Group, Session, SessionType } from '../lib/types'
import { CLIMB_TYPES, DEFAULT_COLORS, DEFAULT_GROUP_COLORS, ENDURANCE_TYPES, GROUPS, HEALTH_TYPES, groupColor, typeInfo } from '../lib/categories'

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

      <GymSettings key={JSON.stringify(config.gyms ?? null)} />
      <ColorSettings />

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

function ColorSettings() {
  const { config, saveConfig } = useStore()
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<Record<string, string>>({})
  const timer = useRef<number | undefined>(undefined)
  // Farbwähler feuert beim Ziehen laufend: erst nach kurzer Pause speichern
  const pick = (t: SessionType, color: string) => {
    setPreview((p) => ({ ...p, [t]: color }))
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => set(t, color).then(() => setPreview({})), 700)
  }
  const pickGroup = (g: Group, color: string) => {
    setPreview((p) => ({ ...p, ['g:' + g]: color }))
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setGroup(g, color).then(() => setPreview({})), 700)
  }
  const setGroup = async (g: Group, color: string | undefined) => {
    setBusy('g:' + g)
    const groupColors = { ...config.groupColors }
    if (!color || color.toLowerCase() === DEFAULT_GROUP_COLORS[g]) delete groupColors[g]
    else groupColors[g] = color
    try {
      await saveConfig({ ...config, groupColors })
    } finally {
      setBusy(null)
    }
  }
  const set = async (t: SessionType, color: string | undefined) => {
    setBusy(t)
    const colors = { ...config.colors }
    if (!color || color.toLowerCase() === DEFAULT_COLORS[t].toLowerCase()) delete colors[t]
    else colors[t] = color
    try {
      await saveConfig({ ...config, colors })
    } finally {
      setBusy(null)
    }
  }
  const row = (t: SessionType) => {
    const custom = !!config.colors?.[t]
    return (
      <div key={t} className="color-row">
        <label className="color-swatch" style={{ background: preview[t] ?? typeInfo(t).color }}>
          <input type="color" value={preview[t] ?? typeInfo(t).color} onChange={(e) => pick(t, e.target.value)} aria-label={`Farbe ${typeInfo(t).label}`} />
        </label>
        <span>
          {typeInfo(t).icon} {typeInfo(t).label}
        </span>
        {busy === t ? <span className="spinner" /> : custom && (
          <button className="btn small" onClick={() => set(t, undefined)}>
            Standard
          </button>
        )}
      </div>
    )
  }
  return (
    <section>
      <h3>Farben der Kategorien</h3>
      <p className="hint">Farbfeld antippen und neue Farbe wählen. Gilt auf allen Geräten.</p>
      <div className="color-group">Alle-Ansicht (Gruppen)</div>
      {GROUPS.map((g) => {
        const custom = !!config.groupColors?.[g.key]
        return (
          <div key={g.key} className="color-row">
            <label className="color-swatch" style={{ background: preview['g:' + g.key] ?? groupColor(g.key) }}>
              <input type="color" value={preview['g:' + g.key] ?? groupColor(g.key)} onChange={(e) => pickGroup(g.key, e.target.value)} aria-label={`Farbe ${g.label}`} />
            </label>
            <span>
              {g.icon} {g.label}
            </span>
            {busy === 'g:' + g.key ? <span className="spinner" /> : custom && (
              <button className="btn small" onClick={() => setGroup(g.key, undefined)}>
                Standard
              </button>
            )}
          </div>
        )
      })}
      <div className="color-row">
        <span className="color-swatch iv-demo" style={{ background: groupColor('endurance') }} />
        <span>Intervall: roter Blitz in der Kategoriefarbe</span>
      </div>
      <div className="color-group">Klettern</div>
      {CLIMB_TYPES.map(row)}
      <div className="color-group">Ausdauer</div>
      {ENDURANCE_TYPES.map(row)}
      <div className="color-group">Mobilität & Physio</div>
      {HEALTH_TYPES.map(row)}
    </section>
  )
}
