import { useRef, useState } from 'react'
import { GithubBackend, loadGithubSettings, saveGithubSettings } from '../lib/backend'
import { bluetoothAvailable } from '../lib/progressor'
import { useStore } from '../lib/store'
import { STRAVA_DEFAULT_OFF, stravaTypeOn } from '../lib/strava'
import { GymSettings } from './GymSettings'
import { allDevices } from '../lib/devices'
import { DeviceSettings } from './DeviceSettings'
import { refKey, refName, refVals } from '../lib/fingerProfile'
import type { FingerRef } from '../lib/types'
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

      <StravaSettings />
      <GymSettings key={JSON.stringify(config.gyms ?? null)} />
      <ColorSettings />

      <DeviceSettings />
      <FingerProfileSettings key={JSON.stringify(config.finger ?? null)} />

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

/** Pro Kategorie wählen, ob erledigte Einheiten zu Strava gehen (liest scripts/strava-push.mjs im Daten-Repo). */
function StravaSettings() {
  const { config, saveConfig } = useStore()
  const [busy, setBusy] = useState<string | null>(null)
  const types = config.strava?.types ?? {}
  const store = async (key: string, strava: NonNullable<typeof config.strava>) => {
    setBusy(key)
    try {
      await saveConfig({ ...config, strava })
    } finally {
      setBusy(null)
    }
  }
  const toggle = (t: SessionType, on: boolean) => {
    const next = { ...types }
    // Gleich wie der Standard: Eintrag weglassen
    if (on === !STRAVA_DEFAULT_OFF.includes(t)) delete next[t]
    else next[t] = on
    return store(t, { ...config.strava, types: next })
  }
  const row = (t: SessionType) => (
    <label key={t} className="check strava-row">
      <input type="checkbox" checked={stravaTypeOn(t, config)} disabled={!!busy} onChange={(e) => toggle(t, e.target.checked)} />
      <span>
        {typeInfo(t).icon} {typeInfo(t).label}
      </span>
      {busy === t && <span className="spinner" />}
    </label>
  )
  const skipRoll = config.strava?.skipBlackroll ?? true
  return (
    <section>
      <h3>Strava-Upload</h3>
      <p className="hint">
        Erledigte Einheiten dieser Kategorien lädt das Daten-Repo automatisch zu Strava hoch. Beim Speichern einer Einheit lässt sich das für diese eine
        Einheit ändern. Ausdauer ist aus, weil sie schon von Garmin kommt; Einträge, die von Strava stammen, gehen nie zurück.
      </p>
      <div className="color-group">Klettern</div>
      {CLIMB_TYPES.map(row)}
      <div className="color-group">Mobilität & Physio</div>
      {HEALTH_TYPES.map(row)}
      <label className="check strava-row">
        <input
          type="checkbox"
          checked={skipRoll}
          disabled={!!busy}
          onChange={(e) => store('roll', { ...config.strava, skipBlackroll: e.target.checked ? undefined : false })}
        />
        <span>Reine Blackroll-Einheiten auslassen</span>
        {busy === 'roll' && <span className="spinner" />}
      </label>
      <div className="color-group">Ausdauer</div>
      <p className="hint warn">
        ⚠️ Achtung Doppel: Aktivitäten, die Garmin schon über Strava in die App lädt, sind bereits auf Strava. Schaltest du hier eine
        Ausdauer-Kategorie ein und erfasst dieselbe Aktivität zusätzlich in der App, landet sie doppelt auf Strava. Die von Strava
        geladenen Einträge selbst lädt die App nie zurück.
      </p>
      {ENDURANCE_TYPES.map(row)}
      <p className="hint">Gilt für Einheiten, die neu gespeichert werden. Schon hochgeladene bleiben auf Strava.</p>
    </section>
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
      <p className="hint warn">
        ⚠️ Achtung Doppel: Aktivitäten, die Garmin schon über Strava in die App lädt, sind bereits auf Strava. Schaltest du hier eine
        Ausdauer-Kategorie ein und erfasst dieselbe Aktivität zusätzlich in der App, landet sie doppelt auf Strava. Die von Strava
        geladenen Einträge selbst lädt die App nie zurück.
      </p>
      {ENDURANCE_TYPES.map(row)}
      <div className="color-group">Mobilität & Physio</div>
      {HEALTH_TYPES.map(row)}
    </section>
  )
}

/** Maximalkraft und Critical Force pro Hand und Griff: Grundlage für %-Ziele (wie FTP). Nach jedem Test automatisch aktualisiert. */
function FingerProfileSettings() {
  const { config, saveConfig } = useStore()
  const p = config.finger ?? {}
  const keys = ['default', ...Object.keys(p.refs ?? {})]
  const [vals, setVals] = useState<Record<string, FingerRef>>(() =>
    Object.fromEntries(keys.map((k) => [k, { ...(refVals(p, k) ?? {}) }])),
  )
  const [add, setAdd] = useState('')
  const [msg, setMsg] = useState('')
  const set = (k: string, f: keyof FingerRef, v: string) =>
    setVals({ ...vals, [k]: { ...vals[k], [f]: v === '' ? undefined : Number(v) } })
  const field = (k: string, f: keyof FingerRef, label: string) => (
    <label>
      {label}
      <input type="number" inputMode="decimal" step="0.5" value={vals[k]?.[f] ?? ''} onChange={(e) => set(k, f, e.target.value)} />
    </label>
  )
  const store = async () => {
    const day = new Date().toISOString().slice(0, 10)
    const { mvcL, mvcR, cfL, cfR } = vals.default ?? {}
    const refs = Object.fromEntries(Object.entries(vals).filter(([k]) => k !== 'default').map(([k, v]) => [k, { ...p.refs?.[k], ...v, updated: day }]))
    await saveConfig({ ...config, finger: { ...p, mvcL, mvcR, cfL, cfR, refs, updated: day } })
    setMsg('Gespeichert. Geplante Einheiten rechnen ihre Ziele jetzt damit.')
  }
  const pinchKeys = allDevices().flatMap((d) => d.holds.filter((h) => h.kind === 'pinch').map((h) => refKey({ device: d.id, hold: h.id, grip: 'pinch' })))
  const hist = [...(p.history ?? [])].reverse().slice(0, 16)
  const pct = (cf?: number, mvc?: number) => (cf && mvc ? `${Math.round((cf / mvc) * 100)} %` : '–')
  return (
    <section>
      <h3>Fingerkraft (Tindeq)</h3>
      <p className="muted">
        Wie die FTP beim Rad: Einheiten mit Ziel in % von MVC oder CF rechnen ihre kg pro Hand aus dem Wert ihres Griffs. Nach einem Max- oder CF-Test
        werden die Werte automatisch übernommen.
      </p>
      {Object.keys(vals).map((k) => {
        const r = (k === 'default' ? p : p.refs?.[k]) ?? {}
        return (
          <div key={k} className="card">
            <b>{refName(k)}</b>
            <div className="grid3">
              {field(k, 'mvcL', 'MVC L kg')}
              {field(k, 'mvcR', 'MVC R kg')}
              <span />
              {field(k, 'cfL', 'CF L kg')}
              {field(k, 'cfR', 'CF R kg')}
            </div>
            <p className="muted">
              CF/MVC: L {pct(vals[k]?.cfL, vals[k]?.mvcL)} · R {pct(vals[k]?.cfR, vals[k]?.mvcR)}
              {(r.wL || r.wR) && ` · W′ L ${r.wL ?? '–'} / R ${r.wR ?? '–'} kg·s`}
              {r.updated && ` · Stand ${r.updated}`}
            </p>
          </div>
        )
      })}
      <div className="row wrap">
        <select value={add} onChange={(e) => setAdd(e.target.value)}>
          <option value="">+ Griff hinzufügen…</option>
          {pinchKeys
            .filter((k) => !vals[k])
            .map((k) => (
              <option key={k} value={k}>
                {refName(k)}
              </option>
            ))}
        </select>
        <button className="btn small" disabled={!add} onClick={() => (setVals({ ...vals, [add]: {} }), setAdd(''))}>
          Hinzufügen
        </button>
        <button className="btn small primary" onClick={store}>
          Speichern
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
      {hist.length > 0 && (
        <table className="results">
          <thead>
            <tr>
              <th>Datum</th>
              <th>Test</th>
              <th>Hand</th>
              <th>kg</th>
            </tr>
          </thead>
          <tbody>
            {hist.map((h, i) => (
              <tr key={i}>
                <td>{h.date}</td>
                <td>
                  {h.kind === 'cf' ? 'CF' : 'MVC'}
                  {h.ref ? ` · ${refName(h.ref)}` : ''}
                </td>
                <td>{h.hand === 'left' ? 'L' : 'R'}</td>
                <td>
                  {h.kg.toFixed(1)}
                  {h.wPrime !== undefined ? ` · W′ ${h.wPrime}` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
