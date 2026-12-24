import { useEffect, useReducer, useRef } from 'react'
import { anyLive, onLiveChange } from './lib/live'
import { Physio } from './components/Physio'
import { Recovery } from './components/Recovery'
import { SectionNav } from './components/SectionNav'
import { useRoute, go, back } from './lib/router'
import { useStore } from './lib/store'
import { TodayView } from './views/TodayView'
import { StatsView } from './views/StatsView'
import { clockOf } from './lib/dates'
import { CalendarView } from './views/CalendarView'
import { ClimbingView } from './views/ClimbingView'
import { EnduranceView } from './views/EnduranceView'
import { HealthView } from './views/HealthView'
import { CampusView } from './views/CampusView'
import { HangboardView } from './views/HangboardView'
import { HangTimer } from './views/HangTimer'
import { FingerTrainer } from './views/FingerTrainer'
import { SessionDetail } from './views/SessionDetail'
import { SessionEditor } from './views/SessionEditor'
import { SessionTracker } from './views/SessionTracker'
import { SettingsView } from './views/SettingsView'
import { PlanView } from './views/PlanView'
import { ExerciseGallery, RoutineView } from './views/RoutineView'
import { ExerciseDetail } from './views/ExerciseDetail'
import { RoutineTimer } from './views/RoutineTimer'
import { StrengthLog } from './views/StrengthLog'
import { InjuryView } from './views/InjuryView'
import { OverviewView } from './views/OverviewView'
import { useOverview } from './lib/landscape'
import { MobilityLog } from './views/MobilityLog'
import type { SessionType } from './lib/types'

const NAV = [
  { key: 'heute', label: 'Heute', icon: '☀️', pages: ['heute'] },
  { key: 'kalender', label: 'Kalender', icon: '📅', pages: ['kalender', 's', 'neu', 'bearbeiten'] },
  { key: 'tracker', label: 'Aufzeichnen', icon: '⏺️', pages: ['tracker', 'train', 'messen', 'campus', 'hangboard', 'crimpblock', 'hangtimer', 'mobility', 'routine', 'rumpf', 'kraft', 'mobil', 'uebungen'] },
  { key: 'planung', label: 'Planung', icon: '🗓️', pages: ['planung'] },
  { key: 'auswertung', label: 'Auswertung', icon: '📊', pages: ['auswertung', 'klettern', 'ausdauer', 'mobilitaet', 'schlaf', 'physio', 'reha'] },
]
const OVERVIEW = { key: 'uebersicht', label: 'Übersicht', icon: '🧭', pages: ['uebersicht'] }
const TOP = ['uebersicht', 'heute', 'planung', 'kalender', 'auswertung', 'klettern', 'ausdauer', 'mobilitaet', 'schlaf', 'physio', 'tracker', 'campus', 'hangboard', 'crimpblock']

export default function App() {
  const { parts, query } = useRoute()
  const { loading, error, authFailed, loadedAt, reload, backend, pending, online, sync } = useStore()
  const [page, a] = parts
  const top = TOP.includes(page) || !page
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])
  const live = anyLive()

  const { tab, start } = useOverview()
  const nav = tab ? [OVERVIEW, ...NAV] : NAV

  // Startseite: auf grossen Bildschirmen die Übersicht, sonst "Heute"
  useEffect(() => {
    if (!page) go(start ? 'uebersicht' : 'heute')
  }, [page, start])
  const first = useRef(true)
  useEffect(() => {
    // Lesezeichen und Verlauf zeigen meist auf #/heute: beim Öffnen am Laptop trotzdem mit der Übersicht beginnen
    if (first.current && start && page === 'heute') location.replace('#/uebersicht')
    first.current = false
  }, [start, page])

  let view
  switch (page) {
    case 'uebersicht':
      view = <OverviewView />
      break
    case 'auswertung':
      view = <StatsView />
      break
    case 'kalender':
      view = <CalendarView />
      break
    case 'klettern':
      view = <ClimbingView tab={a} />
      break
    case 'tracker':
      view = <SessionTracker type={query.get('type') ?? undefined} />
      break
    case 'campus':
      view = <CampusView sub={a} id={parts[2]} />
      break
    case 'hangtimer':
      view = <HangTimer key={a} id={a} />
      break
    case 'hangboard':
      view = <HangboardView key="hang" edit={a} />
      break
    case 'crimpblock':
      view = <HangboardView key="crimp" tool="crimp" edit={a} />
      break
    case 'mobilitaet':
      view = <HealthView tab={a} />
      break
    case 'schlaf':
      view = (
        <div className="page">
          <SectionNav section="all" tab="schlaf" />
          <Recovery />
        </div>
      )
      break
    case 'physio':
      view = (
        <div className="page">
          <SectionNav section="all" tab="physio" />
          <Physio />
        </div>
      )
      break
    case 'reha':
      view = <InjuryView key={`${a}/${parts[2] ?? ''}`} id={a} edit={parts[2] === 'bearbeiten'} />
      break
    case 'ausdauer':
      view = <EnduranceView sport={a} />
      break
    case 'planung':
      view = <PlanView edit={a} />
      break
    case 'einstellungen':
      view = <SettingsView key={a ?? 'list'} sub={a} />
      break
    case 's':
      view = <SessionDetail id={a} />
      break
    case 'neu':
      view = <SessionEditor key={query.toString()} date={query.get('date') ?? undefined} type={(query.get('type') as SessionType) ?? undefined} plan={query.get('plan') ?? undefined} />
      break
    case 'bearbeiten':
      view = <SessionEditor key={a} id={a} />
      break
    case 'train':
      view = <FingerTrainer key={a} id={a} />
      break
    case 'mobility':
      view = <RoutineView key={a ?? 'list'} kind="mobility" edit={a} />
      break
    case 'rumpf':
      view = <RoutineView kind="core" />
      break
    case 'routine':
      view = <RoutineTimer key={a + query.toString()} id={a} intoStrength={query.get('kraft') === '1'} planId={query.get('plan') ?? undefined} then={query.get('then') ?? undefined} />
      break
    case 'kraft':
      view = <StrengthLog />
      break
    case 'mobil':
      view = <MobilityLog />
      break
    case 'uebungen':
      view = a ? <ExerciseDetail key={a} id={a} /> : <ExerciseGallery />
      break
    case 'messen':
      view = <FingerTrainer key="free" />
      break
    default:
      view = <TodayView />
  }

  return (
    <div className={page === 'uebersicht' ? 'app wide' : 'app'}>
      <header>
        {top ? <h1>Training</h1> : <button className="icon back" onClick={() => back()}>‹ Zurück</button>}
        <span className="status">
          {backend.kind === 'local' && <span className="pill warn" onClick={() => go('einstellungen/speicher')}>lokal</span>}
          {!online && <span className="pill warn">offline</span>}
          {pending > 0 && (
            <span className="pill warn" onClick={() => void sync()} title="Wird hochgeladen, sobald wieder Netz da ist">
              ⏳ {pending} offen
            </span>
          )}
          {loadedAt && !loading && <span className="stand">Stand {clockOf(loadedAt)}</span>}
          {loading && <span className="spinner" />}
          <button className="icon" onClick={() => (void sync(), void reload())} aria-label="Neu laden">⟳</button>
          {page !== 'einstellungen' && <button className="icon" onClick={() => go('einstellungen')} aria-label="Einstellungen">⚙</button>}
        </span>
      </header>
      {authFailed && (
        <button className="error banner" onClick={() => go('einstellungen/speicher')}>
          Dein GitHub-Token ist abgelaufen oder ungültig. Änderungen bleiben auf diesem Gerät gespeichert, bis du ein neues einträgst. <b>Token erneuern ›</b>
        </button>
      )}
      {error && <p className="error banner">{error}</p>}
      <main>{view}</main>
      <nav>
        {nav.map((n) => (
          <button key={n.key} className={n.pages.includes(page) ? 'on' : ''} onClick={() => go(n.key)}>
            <span>{n.icon}</span>
            {n.key === 'tracker' && live && <i className="live-dot" />}
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
