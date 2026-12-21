import { useEffect, useReducer } from 'react'
import { anyLive, onLiveChange } from './lib/live'
import { useRoute, go, back } from './lib/router'
import { useStore } from './lib/store'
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
import { MobilityLog } from './views/MobilityLog'
import type { SessionType } from './lib/types'

const NAV = [
  { key: 'kalender', label: 'Kalender', icon: '📅', pages: ['kalender', 'klettern', 'ausdauer', 'mobilitaet', 's', 'neu', 'bearbeiten'] },
  { key: 'planung', label: 'Planung', icon: '🗓️', pages: ['planung'] },
  { key: 'tracker', label: 'Aufzeichnen', icon: '⏺️', pages: ['tracker', 'train', 'messen', 'campus', 'hangboard', 'crimpblock', 'hangtimer', 'mobility', 'routine', 'rumpf', 'kraft', 'mobil', 'uebungen'] },
  { key: 'einstellungen', label: 'Einstellungen', icon: '⚙️', pages: ['einstellungen'] },
]
const TOP = ['planung', 'kalender', 'klettern', 'ausdauer', 'mobilitaet', 'tracker', 'einstellungen', 'campus', 'hangboard', 'crimpblock']

export default function App() {
  const { parts, query } = useRoute()
  const { loading, error, reload, backend, pending, online, sync } = useStore()
  const [page, a] = parts
  const top = (TOP.includes(page) && !(page === 'einstellungen' && a)) || !page
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])
  const live = anyLive()

  useEffect(() => {
    if (!page) go('kalender')
  }, [page])

  let view
  switch (page) {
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
      view = <CalendarView />
  }

  return (
    <div className="app">
      <header>
        {top ? <h1>Training</h1> : <button className="icon back" onClick={() => back()}>‹ Zurück</button>}
        <span className="status">
          {backend.kind === 'local' && <span className="pill warn" onClick={() => go('einstellungen/speicher')}>lokal</span>}
          {!online && <span className="pill warn">offline</span>}
          {pending > 0 && (
            <span className="pill warn" onClick={() => void sync()} title="Wird hochgeladen, sobald wieder Netz da ist">
              ⏳ {pending} nicht synchronisiert
            </span>
          )}
          {loading && <span className="spinner" />}
          <button className="icon" onClick={() => reload()} aria-label="Neu laden">⟳</button>
        </span>
      </header>
      {error && <p className="error banner">{error}</p>}
      <main>{view}</main>
      <nav>
        {NAV.map((n) => (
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
