import { ink } from '../lib/theme'
import { NoteField } from '../components/NoteField'
import { RpeInput } from '../components/Rating'
import { PainInput, painAreas, painOrNone } from '../components/PainInput'
import type { Pain, Project } from '../lib/types'
import { syncProjects } from '../lib/goals'
import { safeSet } from '../lib/idb'
import { useEffect, useReducer, useState } from 'react'
import { StravaChoice } from '../components/StravaChoice'
import { liveChanged, liveEntries, onLiveChange } from '../lib/live'
import { SteepSketch } from '../components/Steepness'
import { sessionIcon, typeInfo } from '../lib/categories'
import {
  GRADES,
  colorRank,
  gymColors,
  gymOf,
  gymsOf,
  RESULT_INFO,
  STEEPNESS,
  STYLE_TAGS,
  colorInfo,
  problemLabel,
  resultLabel,
  resultOf,
  resultsFor,
  steepLabel,
  withBlocks,
} from '../lib/climbing'
import { today } from '../lib/dates'
import { useWakeLock } from '../lib/progressor'
import { lastComment } from '../lib/sets'
import { useTrainingMode } from '../lib/training'
import { attemptPace, secOfDay, timeOf } from '../lib/pace'
import { LastComment } from '../components/LastComment'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import { useStarter } from '../components/Start'
import { workoutKind } from '../lib/workout'
import type { ClimbResult, Problem, Session } from '../lib/types'

// Live-Erfassung einer Boulder-, Board- oder Seil-Session. Fürs Handy gebaut:
// grosse Tasten, letzte Auswahl bleibt stehen, alles wird laufend in localStorage gesichert.

type LiveType = 'boulder' | 'board' | 'rope'
type Mode = 'color' | 'grade'

interface Live {
  type: LiveType
  startedAt: number
  location?: string
  gymId?: string // Halle mit Farbcode (nur Bouldern)
  board?: { name: string; angle?: number }
  problems: Problem[]
  planId?: string // geplante Einheit, die damit erledigt wird
  endedAt?: number // auf «Beenden» getippt: ab hier zählt die Zeit nicht mehr
  mode: Mode
  draft: Problem
}

const BOARDS = ['Tension Board', 'Kilter Board', 'Spray Wall', 'Japan Board']
const ANGLES = [0, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70]

const KEY = 'ta-live'
const PREFS = 'ta-live-prefs'
const load = (): Live | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
const prefs = (): { location?: string; gymId?: string; board?: { name: string; angle?: number }; mode?: Partial<Record<LiveType, Mode>> } => {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? '{}')
  } catch {
    return {}
  }
}

const emptyDraft = (): Problem => ({ grade: '', sent: true, result: 'top', attempts: 1 })

export function SessionTracker({ type: initialType, planId }: { type?: string; planId?: string }) {
  const [live, setLive] = useState<Live | null>(load)
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    if (live) safeSet(KEY, JSON.stringify(live))
    else localStorage.removeItem(KEY)
    liveChanged()
  }, [live])
  const running = !!live && !live.endedAt
  useWakeLock(running)
  useTrainingMode(running && !menu)

  if (!live || menu)
    return (
      <Setup
        initial={(initialType as LiveType) ?? 'boulder'}
        planId={planId}
        live={live}
        onResume={() => setMenu(false)}
        onDiscard={() => (setLive(null), setMenu(false))}
        onStart={(l) => (setLive(l), setMenu(false))}
      />
    )
  if (live.endedAt) return <Finish live={live} onBack={() => setLive({ ...live, endedAt: undefined })} onDone={() => (localStorage.removeItem(KEY), setLive(null))} />
  return <Logger live={live} setLive={setLive} onEnd={() => setLive({ ...live, endedAt: Date.now() })} onBack={() => setMenu(true)} />
}

function Setup({
  initial,
  planId,
  onStart,
  live,
  onResume,
  onDiscard,
}: {
  initial: LiveType
  planId?: string
  onStart: (l: Live) => void
  live: Live | null
  onResume: () => void
  onDiscard: () => void
}) {
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])
  const others = liveEntries().filter((e) => e.key !== 'ta-live')
  const p = prefs()
  const [type, setType] = useState<LiveType>(['boulder', 'board', 'rope'].includes(initial) ? initial : 'boulder')
  const { config, get } = useStore()
  const plan = planId ? get(planId) : undefined
  const gyms = gymsOf(config)
  const [location, setLocation] = useState(p.location ?? '')
  const [gymId, setGymId] = useState<string>(p.gymId ?? gyms[0].id)
  const [board, setBoard] = useState<{ name: string; angle?: number }>(plan?.board ?? p.board ?? { name: 'Tension Board', angle: 40 })
  const start = () => {
    const mode: Mode = p.mode?.[type] ?? (type === 'boulder' ? 'color' : 'grade')
    const gym = type === 'boulder' ? gyms.find((g) => g.id === gymId) : undefined
    safeSet(PREFS, JSON.stringify({ ...p, location, gymId: gym?.id ?? p.gymId, board: type === 'board' ? board : p.board }))
    onStart({
      type,
      startedAt: Date.now(),
      location: gym ? gym.name : location || undefined,
      gymId: gym?.id,
      board: type === 'board' ? board : undefined,
      problems: [],
      ...(plan && plan.status !== 'done' ? { planId: plan.id } : {}),
      mode,
      draft: emptyDraft(),
    })
  }
  return (
    <div className="page tracker">
      <h2>{plan ? plan.title : 'Aufzeichnen'}</h2>
      {plan ? <PlanTask plan={plan} open /> : <PlannedToday />}
      {live && (
        <ResumeCard
          title={`${typeInfo(live.type).icon} ${typeInfo(live.type).label} läuft`}
          sub={`${live.problems.length} erfasst · seit ${Math.round((Date.now() - live.startedAt) / 60000)} min`}
          onResume={onResume}
          onDiscard={onDiscard}
        />
      )}
      {others.map((e) => (
        <ResumeCard key={e.key} title={`${e.icon} ${e.title}`} sub={e.sub} onResume={() => go(e.route)} onDiscard={() => (e.discard(), refresh())} />
      ))}
      <div className="trk-types">
        {(['boulder', 'board', 'rope'] as LiveType[]).map((t) => (
          <button key={t} className={t === type ? 'on' : ''} style={{ '--c': typeInfo(t).color } as React.CSSProperties} onClick={() => setType(t)}>
            <span>{typeInfo(t).icon}</span>
            {typeInfo(t).label}
          </button>
        ))}
      </div>
      {type === 'board' ? (
        <>
          <div className="trk-label">Welches Board?</div>
          <div className="trk-chips wrap">
            {BOARDS.map((n) => (
              <button key={n} className={board.name === n ? 'on' : ''} onClick={() => setBoard({ ...board, name: n })}>
                {n}
              </button>
            ))}
          </div>
          <label>
            Anderes Board / Bezeichnung
            <input value={board.name} onChange={(e) => setBoard({ ...board, name: e.target.value })} />
          </label>
          <div className="trk-label">Winkel</div>
          <div className="trk-chips wrap">
            {ANGLES.map((a) => (
              <button key={a} className={board.angle === a ? 'on' : ''} onClick={() => setBoard({ ...board, angle: a })}>
                {a}°
              </button>
            ))}
          </div>
        </>
      ) : type === 'boulder' ? (
        <>
          <div className="trk-label">Halle (Farbcode)</div>
          <div className="trk-chips wrap">
            {gyms.map((g) => (
              <button key={g.id} className={gymId === g.id ? 'on' : ''} onClick={() => setGymId(g.id)}>
                {g.name}
              </button>
            ))}
            <button onClick={() => go('einstellungen/hallen')}>＋ Halle</button>
          </div>
          <div className="gym-strip">
            {gymColors(gymOf(config, gymId)).map((c) => (
              <i key={c.key} style={{ background: c.hex, outline: c.key === 'schwarz' ? '1px solid #475569' : undefined }} title={c.key} />
            ))}
          </div>
        </>
      ) : (
        <label>
          Ort / Halle (optional)
          <input value={location} placeholder="z.B. Kletterhalle" onChange={(e) => setLocation(e.target.value)} />
        </label>
      )}
      <button className="trk-save" onClick={start} disabled={!!live}>
        Los geht's
      </button>
      {!plan && (
        <>
      <div className="trk-label" style={{ marginTop: 14 }}>
        Kraft & Fingertraining
      </div>
      <div className="trk-types">
        <button style={{ '--c': typeInfo('campus').color } as React.CSSProperties} onClick={() => go('campus')}>
          <span>🪜</span>
          Campus
        </button>
        <button style={{ '--c': typeInfo('finger').color } as React.CSSProperties} onClick={() => go('hangboard')}>
          <span>✋</span>
          Hangboard
        </button>
        <button style={{ '--c': typeInfo('finger').color } as React.CSSProperties} onClick={() => go('crimpblock')}>
          <span>🧱</span>
          Crimpblock
        </button>
        <button style={{ '--c': typeInfo('finger').color } as React.CSSProperties} onClick={() => go('messen')}>
          <span>📈</span>
          Kraft messen
        </button>
        <button style={{ '--c': typeInfo('strength').color } as React.CSSProperties} onClick={() => go('kraft')}>
          <span>🏋️</span>
          Krafttraining
        </button>
        <button style={{ '--c': typeInfo('strength').color } as React.CSSProperties} onClick={() => go('rumpf')}>
          <span>💪</span>
          Rumpf
        </button>
      </div>
      <div className="trk-label" style={{ marginTop: 14 }}>
        Mobilität & Dehnen
      </div>
      <div className="trk-types">
        <button style={{ '--c': typeInfo('mobility').color } as React.CSSProperties} onClick={() => go('mobility')}>
          <span>🧘</span>
          Mobilität & Dehnen
        </button>
        <button style={{ '--c': typeInfo('stretch').color } as React.CSSProperties} onClick={() => go('uebungen')}>
          <span>📖</span>
          Übungen
        </button>
      </div>
        </>
      )}
    </div>
  )
}

/** Aufgabe aus dem Plan, beim Klettern eingeklappt. */
function PlanTask({ plan, open }: { plan: Session; open?: boolean }) {
  const { sessions } = useStore()
  return (
    <>
      <LastComment c={lastComment(sessions, plan)} />
      {plan.notes && (
        <details className="card plan-card" open={open}>
          <summary>{open ? 'Aufgabe' : plan.title}</summary>
          <p className="notes">{plan.notes}</p>
        </details>
      )}
    </>
  )
}

/** Pause seit dem letzten eingetragenen Versuch. */
function SinceLast({ at, rope }: { at: string; rope: boolean }) {
  const [, tick] = useReducer((x: number) => x + 1, 0)
  useEffect(() => {
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [])
  const sec = Math.max(0, secOfDay(timeOf(Date.now())) - secOfDay(at))
  return (
    <div className="since-last">
      Pause seit {rope ? 'der letzten Route' : 'dem letzten Versuch'} <b>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</b>
    </div>
  )
}

function useClock(startedAt: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const s = Math.max(0, Math.floor((now - startedAt) / 1000))
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function Logger({ live, setLive, onEnd, onBack }: { live: Live; setLive: (l: Live | null) => void; onEnd: () => void; onBack: () => void }) {
  const clock = useClock(live.startedAt)
  const { config, saveConfig, get } = useStore()
  const plan = live.planId ? get(live.planId) : undefined
  const lastAt = live.problems.map((p) => p.at).filter(Boolean).sort().at(-1)
  const gym = gymOf(config, live.gymId)
  const [edit, setEdit] = useState<number | null>(null)
  const [showMore, setShowMore] = useState(false)
  const d = live.draft
  const info = typeInfo(live.type)
  const setDraft = (p: Partial<Problem>) => setLive({ ...live, draft: { ...live.draft, ...p } })
  const setMode = (mode: Mode) => {
    const p = prefs()
    safeSet(PREFS, JSON.stringify({ ...p, mode: { ...p.mode, [live.type]: mode } }))
    setLive({ ...live, mode })
  }
  const setResult = (r: ClimbResult) => setDraft({ result: r, sent: r !== 'project' && r !== 'blocks', blocks: r === 'blocks' ? (d.blocks ?? 1) : undefined, attempts: r === 'flash' || r === 'onsight' ? 1 : Math.max(d.attempts ?? 1, r === 'project' || r === 'blocks' ? 1 : 2) })
  const canSave = live.mode === 'color' ? !!d.color : !!d.grade
  const clean = (p: Problem): Problem => {
    const x: Problem = { ...p }
    if (!x.color) delete x.color
    if (!x.tags?.length) delete x.tags
    if (!x.name) delete x.name
    if (!x.style) delete x.style
    if (!x.projectId) delete x.projectId
    if (x.result !== 'blocks') delete x.blocks
    if (!x.highpoint || x.sent) delete x.highpoint
    if (live.mode === 'grade') delete x.color
    if (x.color && live.gymId) x.gym = live.gymId
    return x
  }
  const boardLabel = live.type === 'board' && live.board ? `${live.board.name}${live.board.angle ? ` ${live.board.angle}°` : ''}` : undefined
  // Offene Projekte, die hier vorkommen können: gleiches Board bzw. gleiche Halle
  const projects = (config.projects ?? []).filter((p) => !p.sent && (boardLabel ? p.board === boardLabel : !p.board && (!p.gym || p.gym === live.gymId)))
  const pickProject = (p: Project) =>
    d.projectId === p.id
      ? setDraft({ projectId: undefined, name: undefined })
      : setLive({
          ...live,
          mode: p.color ? 'color' : p.grade ? 'grade' : live.mode,
          draft: { ...d, projectId: p.id, name: p.name, ...(p.color ? { color: p.color } : {}), ...(p.grade ? { grade: p.grade } : {}), result: 'project', sent: false },
        })
  /** Aktuellen Boulder in die Projektliste aufnehmen. */
  const addProject = async () => {
    const p: Project = {
      id: newId(),
      name: d.name?.trim() || 'Ohne Namen',
      created: today(),
      ...(d.grade ? { grade: d.grade } : {}),
      ...(live.mode === 'color' && d.color ? { color: d.color } : {}),
      ...(boardLabel ? { board: boardLabel } : live.gymId ? { gym: live.gymId } : {}),
    }
    setDraft({ projectId: p.id, name: p.name })
    await saveConfig({ ...config, projects: [...(config.projects ?? []), p] })
  }
  const save = () => {
    if (!canSave) return
    const p = { ...clean(d), at: edit === null ? timeOf(Date.now()) : d.at }
    if (!p.at) delete p.at
    const problems = edit === null ? [p, ...live.problems] : live.problems.map((x, i) => (i === edit ? p : x))
    // Grad, Farbe, Steilheit und Seil-Stil bleiben für die nächste Route stehen
    setLive({ ...live, problems, draft: { ...emptyDraft(), color: d.color, grade: live.mode === 'grade' ? d.grade : '', steepness: d.steepness, rope: d.rope } })
    setEdit(null)
    setShowMore(false)
  }
  const again = (i: number) => {
    const p = live.problems[i]
    const attempts = (p.attempts ?? 1) + 1
    const result: ClimbResult = p.result === 'flash' || p.result === 'onsight' ? (live.type === 'rope' ? 'redpoint' : 'top') : resultOf(p)
    setLive({ ...live, problems: live.problems.map((x, j) => (j === i ? { ...x, attempts, result, sent: result !== 'project' && result !== 'blocks', at: timeOf(Date.now()) } : x)) })
  }
  const startEdit = (i: number) => {
    setEdit(i)
    setLive({ ...live, mode: live.problems[i].color ? 'color' : 'grade', draft: { ...live.problems[i] } })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const del = () => {
    if (edit === null) return
    setLive({ ...live, problems: live.problems.filter((_, i) => i !== edit), draft: emptyDraft() })
    setEdit(null)
  }
  const tops = live.problems.filter((p) => p.sent).length
  const more = showMore || !!d.name || !!d.style || !!d.tags?.length

  return (
    <div className="page tracker">
      <div className="trk-head">
        <button className="trk-back" onClick={onBack} aria-label="Zurück">
          ‹
        </button>
        <b>
          {info.icon} {live.type === 'board' && live.board ? `${live.board.name}${live.board.angle ? ` ${live.board.angle}°` : ''}` : info.label}
        </b>
        <span className="trk-clock">⏱ {clock}</span>
      </div>
      {plan && <PlanTask plan={plan} />}
      {lastAt && <SinceLast key={lastAt} at={lastAt} rope={live.type === 'rope'} />}

      {projects.length > 0 && live.type !== 'rope' && (
        <div className="trk-chips" role="group" aria-label="Projekte">
          {projects.map((p) => (
            <button key={p.id} className={d.projectId === p.id ? 'on' : ''} onClick={() => pickProject(p)}>
              🎯 {p.name} {p.grade ?? ''}
            </button>
          ))}
        </div>
      )}
      <div className="seg">
        <button className={live.mode === 'color' ? 'on' : ''} onClick={() => setMode('color')}>
          Hallenfarbe
        </button>
        <button className={live.mode === 'grade' ? 'on' : ''} onClick={() => setMode('grade')}>
          {live.type === 'rope' ? 'Französisch' : 'Fb / Französisch'}
        </button>
      </div>

      {live.mode === 'color' ? (
        <>
          <div className="trk-colors">
            {gymColors(gym).map((c) => (
              <button key={c.key} className={d.color === c.key ? 'sel' : ''} style={{ background: c.hex, color: c.ink }} onClick={() => setDraft({ color: c.key })}>
                {c.key}
              </button>
            ))}
          </div>
          <div className="trk-own">
            <span className="muted">Eigene Einschätzung</span>
            <div className="trk-chips">
              {GRADES.slice(3).map((g) => (
                <button key={g} className={d.grade === g ? 'on' : ''} onClick={() => setDraft({ grade: d.grade === g ? '' : g })}>
                  {g}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="trk-grades">
          {GRADES.slice(3).map((g) => (
            <button key={g} className={d.grade === g ? 'on' : ''} onClick={() => setDraft({ grade: g })}>
              {g}
            </button>
          ))}
        </div>
      )}

      <div className="trk-label">Steilheit</div>
      <div className="trk-steep">
        {STEEPNESS.map((s) => (
          <button key={s.key} className={d.steepness === s.key ? 'on' : ''} onClick={() => setDraft({ steepness: d.steepness === s.key ? undefined : s.key })}>
            <SteepSketch k={s.key} size={40} />
            {s.short}
          </button>
        ))}
      </div>

      {live.type === 'rope' && (
        <div className="seg">
          <button className={d.rope !== 'toprope' ? 'on' : ''} onClick={() => setDraft({ rope: 'lead' })}>
            Vorstieg
          </button>
          <button className={d.rope === 'toprope' ? 'on' : ''} onClick={() => setDraft({ rope: 'toprope' })}>
            Toprope
          </button>
        </div>
      )}

      <div className="trk-label">Ergebnis</div>
      <div className={`trk-results ${live.type === 'rope' ? 'rope' : ''}`}>
        {resultsFor(live.type).map((r) => {
          const ri = RESULT_INFO[r]
          return (
            <button key={r} className={resultOf(d) === r ? 'sel' : ''} style={{ background: ri.color, color: ri.ink }} onClick={() => setResult(r)}>
              {ri.icon} {ri.label}
            </button>
          )
        })}
      </div>

      {resultOf(d) === 'blocks' && (
        <div className="trk-att" role="group" aria-label="Anzahl Blocks">
          <button aria-label="Ein Block weniger" onClick={() => setDraft({ blocks: Math.max(1, (d.blocks ?? 1) - 1) })}>
            −
          </button>
          <div>
            <b>{d.blocks ?? 1}</b>
            <span>{(d.blocks ?? 1) === 1 ? 'Block' : 'Blocks'}</span>
          </div>
          <button aria-label="Ein Block mehr" onClick={() => setDraft({ blocks: (d.blocks ?? 1) + 1 })}>
            +
          </button>
        </div>
      )}

      <div className="trk-att">
        <button onClick={() => setDraft({ attempts: Math.max(1, (d.attempts ?? 1) - 1) })}>−</button>
        <div>
          <b>{d.attempts ?? 1}</b>
          <span>{(d.attempts ?? 1) === 1 ? 'Versuch' : 'Versuche'}</span>
        </div>
        <button onClick={() => setDraft({ attempts: (d.attempts ?? 1) + 1, ...(d.result === 'flash' || d.result === 'onsight' ? { result: live.type === 'rope' ? 'redpoint' : 'top' } : {}) })}>+</button>
      </div>

      <button className="goal-toggle trk-more" aria-expanded={more} onClick={() => setShowMore(!showMore)}>
        {more ? '▾' : '▸'} Stil, Name, Notiz
      </button>
      {more && (
        <div className="trk-chips wrap">
          {STYLE_TAGS.map((t) => {
            const on = d.tags?.includes(t)
            return (
              <button key={t} className={on ? 'on' : ''} onClick={() => setDraft({ tags: on ? d.tags!.filter((x) => x !== t) : [...(d.tags ?? []), t] })}>
                {t}
              </button>
            )
          })}
        </div>
      )}
      {more && (
        <div className="row2">
          <input placeholder={live.type === 'board' ? 'Name (Board)' : 'Name'} value={d.name ?? ''} onChange={(e) => setDraft({ name: e.target.value })} />
          <input placeholder="Notiz" value={d.style ?? ''} onChange={(e) => setDraft({ style: e.target.value })} />
        </div>
      )}

      {live.type !== 'rope' && !d.projectId && canSave && (
        <button className="btn small" onClick={() => void addProject()}>
          🎯 Als Projekt merken
        </button>
      )}
      {d.projectId && !d.sent && <input placeholder="Highpoint, z.B. bis Zug 6" aria-label="Highpoint" value={d.highpoint ?? ''} onChange={(e) => setDraft({ highpoint: e.target.value })} />}

      <button className="trk-save" disabled={!canSave} onClick={save}>
        {edit === null ? '+ Speichern' : '✓ Aktualisieren'}
      </button>
      {edit !== null && (
        <div className="row2">
          <button className="btn" onClick={() => { setEdit(null); setDraft(emptyDraft()) }}>
            Abbrechen
          </button>
          <button className="btn danger" onClick={del}>
            Löschen
          </button>
        </div>
      )}

      <div className="trk-label">
        Heute · {live.problems.length} {live.type === 'rope' ? 'Routen' : 'Boulder'} · {tops} geschafft{withBlocks(live.problems) > 0 && ` · ${withBlocks(live.problems)} mit Blocks`}
      </div>
      {live.problems.map((p, i) => (
        <ProblemRow key={i} p={p} onTap={() => startEdit(i)} onAgain={() => again(i)} active={edit === i} />
      ))}

      <button className="btn trk-end" onClick={onEnd}>
        Session beenden
      </button>
    </div>
  )
}

export function ProblemRow({ p, onTap, onAgain, active }: { p: Problem; onTap?: () => void; onAgain?: () => void; active?: boolean }) {
  const c = colorInfo(p.color)
  const r = RESULT_INFO[resultOf(p)]
  return (
    <div className={`trk-row ${active ? 'active' : ''}`} onClick={onTap}>
      <span className="dot" style={{ background: c?.hex ?? 'var(--card2)', borderColor: c?.key === 'schwarz' ? '#475569' : 'transparent' }} />
      <span className="trk-row-main">
        <b>{problemLabel(p)}</b>
        {p.name && <span> „{p.name}“</span>}
        <span className="sub">
          {[p.projectId && '🎯 Projekt', p.highpoint, steepLabel(p.steepness), p.rope === 'toprope' ? 'Toprope' : p.rope === 'lead' ? 'Vorstieg' : '', p.tags?.join(', '), p.style].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="trk-res" style={{ color: r.color === '#475569' ? 'var(--muted)' : ink(r.color) }}>
        {r.icon} {resultLabel(p)}
        <span className="sub">{p.attempts ?? 1} V.</span>
      </span>
      {onAgain && (
        <button
          className="icon trk-again"
          aria-label="Nochmal versucht"
          onClick={(e) => {
            e.stopPropagation()
            onAgain()
          }}
        >
          ↻
        </button>
      )}
    </div>
  )
}

function Finish({ live, onBack, onDone }: { live: Live; onBack: () => void; onDone: () => void }) {
  const { save, config, saveConfig, get } = useStore()
  const plan = live.planId ? get(live.planId) : undefined
  const [share, setShare] = useState(false)
  const [pain, setPain] = useState<Pain>({})
  const [rpe, setRpe] = useState<number>()
  const [notes, setNotes] = useState('')
  const [strava, setStrava] = useState<boolean | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round(((live.endedAt ?? Date.now()) - live.startedAt) / 60000))
  const ps = live.problems
  const tops = ps.filter((p) => p.sent)
  const flashes = ps.filter((p) => p.result === 'flash' || p.result === 'onsight')
  const info = typeInfo(live.type)

  const submit = async () => {
    setBusy(true)
    setErr('')
    const start = new Date(live.startedAt)
    const pad = (n: number) => String(n).padStart(2, '0')
    const date = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
    const s: Session = {
      ...(plan ?? {}),
      id: plan?.id ?? newId(),
      date: date || today(),
      time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
      section: 'climbing',
      type: live.type,
      status: 'done',
      title: plan ? plan.title : live.type === 'board' && live.board ? `${live.board.name}${live.board.angle ? ` ${live.board.angle}°` : ''}` : info.label,
      durationMin: min,
      rpe,
      source: plan?.source ?? 'app',
      problems: [...ps].reverse(),
    }
    if (live.location) s.location = live.location
    if (live.board) s.board = live.board
    Object.assign(s, painOrNone(pain))
    if (notes.trim()) s.comment = notes.trim()
    if (notes.trim() && share) s.stravaNote = true
    if (strava !== undefined) s.strava = strava
    try {
      await save(s, plan)
      const projects = syncProjects(config.projects, s.problems ?? [], s.date)
      if (projects) await saveConfig({ ...config, projects })
      onDone()
      go(`s/${encodeURIComponent(s.id)}`)
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }

  return (
    <div className="page tracker">
      <div className="trk-head">
        <b>Session beenden</b>
        <span className="trk-clock">{Math.floor(min / 60)}:{String(min % 60).padStart(2, '0')} h</span>
      </div>
      <div className="trk-kpis">
        <div>
          <b>{ps.length}</b>
          <span>{live.type === 'rope' ? 'Routen' : 'Boulder'}</span>
        </div>
        <div>
          <b>{tops.length}</b>
          <span>geschafft{withBlocks(ps) > 0 && ` (+${withBlocks(ps)} mit Blocks)`}</span>
        </div>
        <div>
          <b>{flashes.length}</b>
          <span>{live.type === 'rope' ? 'Onsight/Flash' : 'Flash'}</span>
        </div>
      </div>
      <RpeInput value={rpe} onChange={setRpe} />
      <PainInput areas={painAreas({ id: '', title: '', type: live.type })} value={pain} onChange={setPain} />
      <SessionSummary problems={ps} />
      <NoteField value={notes} onChange={setNotes} placeholder="Wie lief's, Haut, Knie …" share={share} onShare={setShare} />
      <StravaChoice s={{ id: '', date: '', section: 'climbing', type: live.type, status: 'done', title: '', strava }} onChange={setStrava} />
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Session speichern'}
      </button>
      <button className="btn" onClick={onBack}>
        ▶ Training fortsetzen
      </button>
    </div>
  )
}

/** Gradpyramide (Farben bzw. Grade) und Steilheitsverteilung einer Liste von Problemen. */
export function SessionSummary({ problems, onlySent = true }: { problems: Problem[]; onlySent?: boolean }) {
  const { config } = useStore()
  const list = onlySent ? problems.filter((p) => p.sent) : problems
  // Farben je Halle gruppiert (Überschrift = Halle), schwerste zuerst
  const gymIds = [...new Set(list.filter((p) => p.color).map((p) => gymOf(config, p.gym).id))]
  const byGym = gymIds.map((gid) => {
    const g = gymOf(config, gid)
    const rows = gymColors(g)
      .map((c) => ({ c, n: list.filter((p) => p.color === c.key && gymOf(config, p.gym).id === gid).length }))
      .filter((x) => x.n)
      .sort((a, b) => colorRank(b.c.key, g) - colorRank(a.c.key, g))
    return { g, rows }
  })
  const byGrade = GRADES.map((g) => ({ g, n: list.filter((p) => !p.color && p.grade === g).length })).filter((x) => x.n).reverse()
  const max = Math.max(1, ...byGym.flatMap((x) => x.rows.map((r) => r.n)), ...byGrade.map((x) => x.n))
  const steep = STEEPNESS.map((s) => ({ s, n: problems.filter((p) => p.steepness === s.key).length }))
  const steepTotal = steep.reduce((a, b) => a + b.n, 0)
  const shades = ['#94a3b8', '#64748b', '#3b82f6', '#1d4ed8']
  if (!problems.length) return <p className="muted">Noch nichts erfasst.</p>
  const pace = attemptPace(problems)
  return (
    <>
      {pace && (
        <p className="pace-line">
          Zwischen den Einträgen im Schnitt <b>{pace.restMin.toLocaleString('de-CH')} min</b>, {pace.perHour.toLocaleString('de-CH')} Versuche pro Stunde
        </p>
      )}
      {(byGym.length > 0 || byGrade.length > 0) && <div className="trk-label">Pyramide ({onlySent ? 'geschafft' : 'alle'})</div>}
      {byGym.map(({ g, rows }) => (
        <div key={g.id} className="pyr-group">
          <div className="pyr-gym">{g.name}</div>
          {rows.map(({ c, n }) => (
            <div key={c.key} className="pyr-row">
              <span className="grade">{c.key}</span>
              <span className="pyr-track">
                <span className="pyr-bar" style={{ width: `${(n / max) * 100}%`, background: c.hex, color: c.ink, outline: c.key === 'schwarz' ? '1px solid #475569' : undefined }}>
                  {n}
                </span>
              </span>
            </div>
          ))}
        </div>
      ))}
      {byGrade.length > 0 && byGym.length > 0 && <div className="pyr-gym">Grade</div>}
      {byGrade.map(({ g, n }) => (
        <div key={g} className="pyr-row">
          <span className="grade">{g}</span>
          <span className="pyr-track">
            <span className="pyr-bar" style={{ width: `${(n / max) * 100}%`, background: 'var(--ok)', color: '#05230f' }}>
              {n}
            </span>
          </span>
        </div>
      ))}
      {steepTotal > 0 && (
        <>
          <div className="trk-label">Steilheit (alle Versuche)</div>
          <div className="trk-steepbar">
            {steep.map(({ s, n }, i) => n > 0 && <i key={s.key} style={{ flex: n, background: shades[i] }} />)}
          </div>
          <div className="trk-steeplegend">
            {steep.map(({ s, n }, i) => (
              <span key={s.key}>
                <i style={{ background: shades[i] }} />
                {s.short} {n}
              </span>
            ))}
          </div>
        </>
      )}
    </>
  )
}

/** Hinweis auf eine laufende Aufzeichnung mit Fortsetzen / Verwerfen (Verwerfen braucht zweiten Tipp). */
export function ResumeCard({ title, sub, onResume, onDiscard }: { title: string; sub: string; onResume: () => void; onDiscard: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <div className="resume-card">
      <div>
        <b>
          <i className="live-dot static" /> {title}
        </b>
        <span className="sub">{sub}</span>
      </div>
      <div className="row2">
        <button className="btn primary" onClick={onResume}>
          ▶ Fortsetzen
        </button>
        <button className={`btn ${sure ? 'danger' : ''}`} onClick={() => (sure ? onDiscard() : setSure(true))}>
          {sure ? 'Wirklich abbrechen? Nichts wird gespeichert' : '✕ Abbrechen'}
        </button>
      </div>
    </div>
  )
}

/** Heute geplante Einheiten, die sich direkt starten lassen (Verpasstes von gestern erscheint nicht mehr). */
function PlannedToday() {
  const { sessions, config, ensureRange } = useStore()
  const t = today()
  useEffect(() => {
    ensureRange(t, t)
  }, [t, ensureRange])
  const { start, sheet } = useStarter()
  const list = sessions
    .filter((s) => s.status === 'planned' && s.date === t && workoutKind(s, config))
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  if (!list.length) return null
  return (
    <>
      <div className="trk-label">Heute geplant</div>
      {list.map((s) => (
        <button key={s.id} className="card planned-start" style={{ '--c': typeInfo(s.type).color } as React.CSSProperties} onClick={() => start(s)}>
          <span className="ps-icon">{sessionIcon(s)}</span>
          <span className="ps-body">
            <b>{s.title}</b>
            <span className="muted">
              {s.time ? `${s.time} · ` : ''}
              {s.durationMin ? `${s.durationMin} min · ` : ''}
              {typeInfo(s.type).label}
            </span>
          </span>
          <span className="ps-go">▶</span>
        </button>
      ))}
      {sheet}
    </>
  )
}
