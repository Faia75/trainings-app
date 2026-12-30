import { beep, say, setSound, soundSettings, type SoundMode } from '../lib/sound'
import { activeInjuries } from '../lib/injuries'
import { InjuryList } from './InjuryView'
import { useEffect, useRef, useState } from 'react'
import { GithubBackend, loadGithubSettings, saveGithubSettings } from '../lib/backend'
import { bluetoothAvailable } from '../lib/progressor'
import { useStore } from '../lib/store'
import { downloadBackup } from '../lib/backup'
import { kvDel } from '../lib/idb'
import { DEFAULT_LIMITS, limitsOf } from '../lib/readiness'
import { topHr20 } from '../lib/perf'
import { ZONES, zoneLimits, zonesFromThreshold, type ZoneLimits } from '../lib/zones'
import { addDays, shortDate, today } from '../lib/dates'
import { go } from '../lib/router'
import { gymsOf } from '../lib/climbing'
import { WATCH_EVENT, isStale, watchText } from '../lib/watch'
import { STRAVA_DEFAULT_OFF, stravaTypeOn } from '../lib/strava'
import { GymSettings } from './GymSettings'
import { allDevices } from '../lib/devices'
import { FtpSettings } from '../components/FtpSettings'
import { ftpOn } from '../lib/power'
import { DeviceSettings } from './DeviceSettings'
import { balances, refKey, refName, refVals } from '../lib/fingerProfile'
import type { FingerRef, ReadinessLimits } from '../lib/types'
import type { Group, Session, SessionType } from '../lib/types'
import { CLIMB_TYPES, DEFAULT_COLORS, DEFAULT_GROUP_COLORS, ENDURANCE_TYPES, GROUPS, HEALTH_TYPES, groupColor, typeInfo } from '../lib/categories'

interface Page {
  key: string
  label: string
  icon: string
  bg: string // Farbe des Symbol-Kästchens (wie iOS-Einstellungen)
  value?: (ctx: ReturnType<typeof useStore>) => string
  view: () => React.ReactNode
}

const GROUPS_SETTINGS: { title?: string; pages: Page[] }[] = [
  {
    title: 'Daten',
    pages: [
      {
        key: 'speicher',
        label: 'Datenspeicher & Sync',
        icon: '☁️',
        bg: '#2563eb',
        value: ({ backend }) => (backend.kind === 'github' ? 'GitHub' : 'nur lokal'),
        view: () => <StorageSettings />,
      },
      { key: 'sicherung', label: 'Sicherung', icon: '💾', bg: '#64748b', value: () => 'Export / Import', view: () => <BackupSettings /> },
    ],
  },
  {
    title: 'Verbindungen',
    pages: [
      {
        key: 'strava',
        label: 'Strava-Upload',
        icon: '⬆️',
        bg: '#fc4c02',
        value: ({ config }) => {
          const n = [...CLIMB_TYPES, ...HEALTH_TYPES, ...ENDURANCE_TYPES].filter((t) => stravaTypeOn(t, config)).length
          return n ? `${n} Kategorien` : 'aus'
        },
        view: () => <StravaSettings />,
      },
      {
        key: 'tindeq',
        label: 'Tindeq Progressor',
        icon: '📶',
        bg: '#0ea5e9',
        value: () => (bluetoothAvailable() ? 'Bluetooth ✓' : 'kein Bluetooth'),
        view: () => <TindeqSettings />,
      },
    ],
  },
  {
    title: 'Training',
    pages: [
      {
        key: 'fingerkraft',
        label: 'Fingerkraft (MVC / CF)',
        icon: '✋',
        bg: '#a855f7',
        value: ({ config }) => (config.finger?.mvcL || config.finger?.mvcR ? `MVC ${config.finger.mvcL ?? '–'} / ${config.finger.mvcR ?? '–'} kg` : ''),
        view: () => <FingerProfileSettings />,
      },
      { key: 'crimpbloecke', label: 'Crimpblöcke', icon: '🧱', bg: '#7c3aed', value: () => `${allDevices().length}`, view: () => <DeviceSettings /> },
      {
        key: 'hallen',
        label: 'Boulderhallen & Farbcodes',
        icon: '🧗',
        bg: '#16a34a',
        value: ({ config }) => `${gymsOf(config).length}`,
        view: () => <GymSettings />,
      },
      { key: 'ausdauer', label: 'Pulszonen', icon: '❤️', bg: '#dc2626', value: ({ config }) => `Z2 bis ${config.hrEasyMax}`, view: () => <EnduranceSettings /> },
      { key: 'ftp', label: 'FTP Rad', icon: '🚴', bg: '#ea580c', value: ({ config }) => (ftpOn(config.ftp, today()) ? `${ftpOn(config.ftp, today())} W` : ''), view: () => <FtpSettings /> },
      { key: 'uhr', label: 'Garmin: Workouts & Schlaf', icon: '⌚', bg: '#0f766e', value: ({ health, watch }) => (watch && !watch.ok ? '⚠️ Fehler' : watch && isStale(watch) ? '⚠️ kein Abgleich' : watch || Object.keys(health).length ? 'verbunden' : 'nicht eingerichtet'), view: () => <WatchSettings /> },
      { key: 'verletzungen', label: 'Verletzungen & Reha', icon: '🩹', bg: '#ec4899', value: ({ config }) => (activeInjuries(config).length ? `${activeInjuries(config).length} aktiv` : ''), view: () => <InjuryList /> },
      { key: 'toene', label: 'Töne und Stimme', icon: '🔔', bg: '#2563eb', value: () => SOUND_LABEL[soundSettings().mode], view: () => <SoundPage /> },
      { key: 'heute', label: 'Vorschläge auf „Heute“', icon: '☀️', bg: '#d97706', view: () => <ReadinessSettings /> },
    ],
  },
  {
    title: 'Darstellung',
    pages: [{ key: 'farben', label: 'Farben der Kategorien', icon: '🎨', bg: '#db2777', view: () => <ColorSettings /> }],
  },
]

export const SETTINGS_PAGES = GROUPS_SETTINGS.flatMap((g) => g.pages)

/** Einstellungen wie in iOS: Übersicht mit gruppierten Zeilen, Details auf eigener Seite (#/einstellungen/<key>). */
export function SettingsView({ sub }: { sub?: string }) {
  const ctx = useStore()
  const { config, loadWatch } = ctx
  useEffect(() => void loadWatch(), [loadWatch])
  const page = sub ? SETTINGS_PAGES.find((p) => p.key === sub) : undefined
  if (page)
    return (
      <div className="page form settings-sub">
        <h2>
          <span className="set-icon" style={{ background: page.bg }}>
            {page.icon}
          </span>
          {page.label}
        </h2>
        <div key={`${page.key}:${JSON.stringify(page.key === 'hallen' ? config.gyms ?? null : page.key === 'fingerkraft' ? config.finger ?? null : null)}`}>{page.view()}</div>
      </div>
    )
  return (
    <div className="page settings">
      <h2>Einstellungen</h2>
      {GROUPS_SETTINGS.map((g, i) => (
        <div key={i}>
          {g.title && <div className="set-group-title">{g.title}</div>}
          <div className="set-group">
            {g.pages.map((p) => (
              <button key={p.key} className="set-row" onClick={() => go(`einstellungen/${p.key}`)}>
                <span className="set-icon" style={{ background: p.bg }}>
                  {p.icon}
                </span>
                <span className="set-label">{p.label}</span>
                <span className="set-value">{p.value?.(ctx)}</span>
                <span className="chev">›</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function StorageSettings() {
  const { backend } = useStore()
  const cur = loadGithubSettings()
  const [owner, setOwner] = useState(cur?.owner ?? 'Faia75')
  const [repo, setRepo] = useState(cur?.repo ?? 'trainings-daten')
  const [token, setToken] = useState(cur?.token ?? '')
  const [msg, setMsg] = useState<string | null>(null)
  const connect = async () => {
    setMsg('Prüfe Zugriff…')
    try {
      const s = { owner: owner.trim(), repo: repo.trim(), token: token.trim() }
      await new GithubBackend(s).check()
      saveGithubSettings(s)
      await Promise.all(['ta-cache-v1', 'ta-config-v1'].map(kvDel))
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
      <p className="hint">
        Für Sync zwischen iPhone und iPad: GitHub-Token mit Schreibzugriff auf das Daten-Repo erstellen (github.com → Settings → Developer settings →
        Fine-grained tokens → nur Repo „trainings-daten“, Berechtigung „Contents: Read and write“).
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
      {msg && <p className="hint">{msg}</p>}
    </section>
  )
}

const SYNC_POLL_MS = 5000
const SYNC_WAIT_MS = 3 * 60_000

/** Letzter Abgleich mit intervals.icu und «Jetzt abgleichen». */
function WatchSync({ repo }: { repo: string }) {
  const { backend, watch, loadWatch, sync, reload } = useStore()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  const start = async () => {
    setBusy(true)
    setMsg('Abgleich läuft, das dauert etwa eine Minute …')
    try {
      await sync() // Ungesendetes zuerst hochladen, sonst fehlt es im Abgleich
      const before = (await loadWatch())?.at
      await backend.dispatch!(WATCH_EVENT)
      const until = Date.now() + SYNC_WAIT_MS
      while (alive.current && Date.now() < until) {
        await new Promise((ok) => setTimeout(ok, SYNC_POLL_MS))
        const w = alive.current ? await loadWatch() : null
        if (w && w.at !== before) {
          setMsg('')
          void reload() // neue Werte der Uhr zeigen
          return
        }
      }
      setMsg('Noch kein Ergebnis. Sieh bei GitHub nach, ob der Abgleich läuft.')
    } catch (e) {
      setMsg(`Nicht gestartet: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  const state = watch && watchText(watch)
  return (
    <div className="card watch-sync">
      <b>Abgleich mit der Uhr</b>
      <p className={state?.bad ? 'sub warn' : 'sub'}>{state ? state.text : 'Noch kein Abgleich aufgezeichnet.'}</p>
      {watch?.errors?.map((e) => (
        <p key={e} className="error">
          {e}
        </p>
      ))}
      <div className="actions">
        <button className="btn small" disabled={busy} onClick={start}>
          {busy ? 'Läuft …' : 'Jetzt abgleichen'}
        </button>
        <a href={`${repo}/actions/workflows/intervals-sync.yml`} target="_blank" rel="noreferrer">
          Läufe bei GitHub
        </a>
      </div>
      {msg && <p className="hint">{msg}</p>}
      <p className="hint">Planänderungen gehen von selbst nach wenigen Minuten hinaus.</p>
    </div>
  )
}

/** Anleitung für die Verbindung zur Uhr. Der Schlüssel gehört ins Daten-Repo, nicht in die App. */
function WatchSettings() {
  const { health, config } = useStore()
  const l = zoneLimits('run', config)
  const s = loadGithubSettings()
  const repo = s ? `https://github.com/${s.owner}/${s.repo}` : undefined
  const last = Object.keys(health).sort().at(-1)
  return (
    <section>
      <p>
        {last ? `Letzte Werte vom ${shortDate(last)}.` : 'Noch nicht eingerichtet.'} Über das Portal intervals.icu kommen geplante Ausdauereinheiten mit Ablauf auf die Garmin-Uhr, und Schlaf, Ruhepuls und HRV landen auf „Heute“.
      </p>
      {repo && <WatchSync repo={repo} />}
      <ol className="guide">
        <li>
          Konto auf{' '}
          <a href="https://intervals.icu" target="_blank" rel="noreferrer">
            intervals.icu
          </a>{' '}
          anlegen und in den Einstellungen Garmin verbinden. Tageswerte (Wellness) und das Hochladen geplanter Workouts einschalten.
        </li>
        <li>
          Dort deine Pulszonen eintragen: Z1 bis {l.z1}, Z2 bis {l.easy}, Z3 bis {l.hard - 1}, Z4 bis {l.z4}.
        </li>
        <li>Unter „Developer Settings“ den API-Schlüssel kopieren.</li>
        <li>
          {repo ? (
            <a href={`${repo}/settings/secrets/actions/new`} target="_blank" rel="noreferrer">
              Neues Secret im Daten-Repo
            </a>
          ) : (
            'Neues Secret im Daten-Repo'
          )}{' '}
          mit dem Namen <code>INTERVALS_API_KEY</code> anlegen und den Schlüssel einfügen.
        </li>
        <li>„Jetzt abgleichen“ antippen. Danach läuft der Abgleich bei jeder Planänderung und mehrmals täglich.</li>
      </ol>
      <p className="hint">Damit liegen deine Garmin-Daten auch bei intervals.icu. Ohne Verbindung kannst du Schlaf, Ruhepuls und HRV im Tages-Check unter „Sonst etwas?“ eintragen.</p>
    </section>
  )
}

/** Obergrenzen Z1–Z4; Z3 endet einen Schlag vor "hart". */
const ZONE_FIELDS: { zone: number; get: (l: ZoneLimits) => number; set: (l: ZoneLimits, v: number) => ZoneLimits }[] = [
  { zone: 0, get: (l) => l.z1, set: (l, v) => ({ ...l, z1: v }) },
  { zone: 1, get: (l) => l.easy, set: (l, v) => ({ ...l, easy: v }) },
  { zone: 2, get: (l) => l.hard - 1, set: (l, v) => ({ ...l, hard: v + 1 }) },
  { zone: 3, get: (l) => l.z4, set: (l, v) => ({ ...l, z4: v }) },
]
const zonesOk = (l: ZoneLimits) => l.z1 > 60 && l.easy > l.z1 && l.hard - 1 > l.easy && l.z4 >= l.hard && l.z4 < 230

function EnduranceSettings() {
  const { config, saveConfig, sessions, ensureRange } = useStore()
  useEffect(() => {
    void ensureRange(addDays(today(), -365), today())
  }, [ensureRange])
  const [foot, setFoot] = useState(() => zoneLimits('run', config))
  const [ride, setRide] = useState(() => zoneLimits('ride', config))
  const [msg, setMsg] = useState('')
  const ok = zonesOk(foot) && zonesOk(ride)
  return (
    <section>
      <p className="muted">
        Z2 endet dort, wo du gerade noch ganze Sätze sprechen kannst. Z4 beginnt kurz unter der Schwelle, die du etwa eine Stunde halten kannst. Ändern sich die Grenzen, rechnet die App auch alle alten
        Einheiten neu.
      </p>
      <ZoneEditor title="Laufen, Langlauf, Skitour, Berg" v={foot} onChange={setFoot} best={topHr20(sessions, false)} />
      <ZoneEditor title="Velo" v={ride} onChange={setRide} best={topHr20(sessions, true)} />
      {!config.hrZones && <p className="hint">Bis auf „Z2 bis“ zu Fuss sind die Grenzen geschätzt.</p>}
      <button className="btn small" disabled={!ok} onClick={() => saveConfig({ ...config, hrEasyMax: foot.easy, hrZones: { foot, ride } }).then(() => setMsg('Gespeichert.'))}>
        Speichern
      </button>
      {!ok && <p className="hint">Jede Zone muss höher enden als die davor.</p>}
      {msg && <p className="hint">{msg}</p>}
    </section>
  )
}

function ZoneEditor({ title, v, onChange, best }: { title: string; v: ZoneLimits; onChange: (l: ZoneLimits) => void; best?: Session }) {
  const [thr, setThr] = useState('')
  const t = Number(thr)
  return (
    <div className="card">
      <b>{title}</b>
      <div className="zone-edit">
        {ZONE_FIELDS.map((f) => (
          <label key={f.zone}>
            <i style={{ background: ZONES[f.zone].color }} />
            {ZONES[f.zone].label} bis
            <input type="number" inputMode="numeric" value={f.get(v) || ''} onChange={(e) => onChange(f.set(v, Number(e.target.value)))} />
          </label>
        ))}
      </div>
      <label>
        Schwellenpuls, falls bekannt
        <span className="row">
          <input type="number" inputMode="numeric" placeholder={best ? `z. B. ${best.endurance!.hr20}` : ''} value={thr} onChange={(e) => setThr(e.target.value)} />
          <button className="btn small" disabled={!(t >= 120 && t <= 210)} onClick={() => onChange(zonesFromThreshold(t))}>
            Zonen berechnen
          </button>
        </span>
      </label>
      {best && (
        <p className="hint">
          Dein höchster 20-Minuten-Puls der letzten 12 Monate: <b>{best.endurance!.hr20}</b> ({shortDate(best.date)}, {best.title}). War das voll am Limit, liegt dein Schwellenpuls etwa dort.
        </p>
      )}
    </div>
  )
}

const LIMIT_TEXT: Record<keyof ReadinessLimits, string> = {
  fingerEasy: 'Finger: Max wird leicht ab',
  fingerStop: 'Finger: kein Fingertraining ab',
  kneeNoRun: 'Knie bei Belastung: nicht laufen ab',
  kneeStop: 'Knie bei Belastung: Beine pausieren ab',
  exercise: 'Einzelne Übung: vor dem nächsten Mal nachfragen ab',
}

const SOUND_LABEL: Record<SoundMode, string> = { off: 'Aus', tone: 'Ton', voice: 'Ton und Stimme' }
function SoundPage() {
  const [v, setV] = useState(soundSettings)
  const set = (p: Partial<typeof v>) => {
    const next = { ...v, ...p }
    setV(next)
    setSound(next)
  }
  return (
    <section>
      <p className="muted">Gilt für die Timer auf diesem Gerät.</p>
      <div className="seg" role="group" aria-label="Töne">
        {(Object.keys(SOUND_LABEL) as SoundMode[]).map((m) => (
          <button key={m} className={v.mode === m ? 'on' : ''} aria-pressed={v.mode === m} onClick={() => set({ mode: m })}>
            {SOUND_LABEL[m]}
          </button>
        ))}
      </div>
      {v.mode !== 'off' && (
        <>
          <label>
            Lautstärke
            <input type="range" min={0.1} max={1} step={0.1} value={v.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={v.loud} onChange={(e) => set({ loud: e.target.checked })} /> Auch bei Stummschaltung (iPhone, iPad)
          </label>
          <p className="hint">Dafür hält das Gerät Musik aus anderen Apps an, sobald ein Ton kommt.</p>
          <button className="btn" onClick={() => (beep(990, 300), say('Rechts. Wand-Frosch. Drücken.'))}>
            Testen
          </button>
        </>
      )}
    </section>
  )
}

function ReadinessSettings() {
  const { config, saveConfig } = useStore()
  const [v, setV] = useState(() => limitsOf(config))
  const [msg, setMsg] = useState('')
  return (
    <section>
      <p className="muted">Ab diesen Schmerzwerten (0 bis 10) schlägt die Seite „Heute“ etwas anderes vor. Entscheiden tust immer du.</p>
      {(Object.keys(LIMIT_TEXT) as (keyof ReadinessLimits)[]).map((k) => (
        <label key={k}>
          {LIMIT_TEXT[k]}
          <input type="number" inputMode="numeric" min={1} max={10} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} />
        </label>
      ))}
      <p className="hint">Das sind Startwerte. Gleiche die Knie-Grenzen mit deiner Physio ab.</p>
      <div className="actions">
        <button className="btn small" onClick={() => saveConfig({ ...config, readiness: v }).then(() => setMsg('Gespeichert.'))}>
          Speichern
        </button>
        <button className="btn small" onClick={() => setV(DEFAULT_LIMITS)}>
          Startwerte
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </section>
  )
}

function TindeqSettings() {
  return (
    <section>
      <p className="muted">
        Bluetooth in diesem Browser: <strong>{bluetoothAvailable() ? 'verfügbar ✓' : 'nicht verfügbar'}</strong>
        {!bluetoothAvailable() && ' – auf iPhone/iPad die App in der Bluefy-App öffnen.'}
      </p>
      <p className="hint">Ohne Tindeq lässt sich die Ansicht mit einem Demo-Gerät ausprobieren.</p>
    </section>
  )
}

function BackupSettings() {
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
    <section>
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
    </section>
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
      <p className="hint">
        Erledigte Einheiten dieser Kategorien lädt das Daten-Repo automatisch zu Strava hoch. Beim Speichern einer Einheit lässt sich das für diese eine
        Einheit ändern. Ausdauer ist aus, weil sie schon von Garmin kommt; Einträge, die von Strava stammen, gehen nie zurück.
      </p>
      <p className="hint">Mit gehen Titel, Dauer, Übungen und Sätze. Plantext, Schmerz, RPE und Ort bleiben in der App, deine Notiz auch, ausser du schickst sie beim Speichern ausdrücklich mit.</p>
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
      <p className="muted">
        Wie die FTP beim Rad: Einheiten mit Ziel in % von MVC oder CF rechnen ihre kg pro Hand aus dem Wert ihres Griffs. Nach einem Max- oder CF-Test
        werden die Werte automatisch übernommen.
      </p>
      <label className="row">
        <input
          type="checkbox"
          checked={balances(p)}
          onChange={(e) => saveConfig({ ...config, finger: { ...p, balance: e.target.checked ? 'weaker' : 'own' } })}
        />
        Beide Hände an die schwächere angleichen
      </label>
      <p className="muted">
        {balances(p)
          ? 'Beide Hände trainieren mit dem Wert der schwächeren Hand (pro Griff). So holt die schwächere Seite auf, statt dass der Unterschied wächst.'
          : 'Jede Hand trainiert mit ihrem eigenen Wert.'}
        {(() => {
          const d = (a?: number, b?: number) => (a && b ? Math.round((Math.abs(a - b) / Math.max(a, b)) * 100) : undefined)
          const m = d(p.mvcL, p.mvcR)
          const c = d(p.cfL, p.cfR)
          const weak = (a?: number, b?: number) => (a && b && a !== b ? (a < b ? 'links' : 'rechts') : '')
          return m !== undefined || c !== undefined
            ? ` Aktuell: MVC ${m ?? '–'} % schwächer ${weak(p.mvcL, p.mvcR)}, CF ${c ?? '–'} % schwächer ${weak(p.cfL, p.cfR)}.`
            : ''
        })()}
      </p>
      <label>
        Körpergewicht (kg), für Fingerkraft in % davon
        <input type="number" inputMode="decimal" step="0.5" defaultValue={config.bodyKg ?? ''} onBlur={(e) => {
          const bodyKg = Number(e.target.value) || undefined
          if (bodyKg !== config.bodyKg) void saveConfig({ ...config, bodyKg })
        }} />
      </label>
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
