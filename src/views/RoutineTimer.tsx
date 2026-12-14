import { useEffect, useMemo, useRef, useState } from 'react'
import { CORE_ROUTINES, DEFAULT_ROUTINES, exDef, routineSec, routineSteps, sketchOf, type TimedRoutine } from '../lib/exercises'
import { Sketch } from '../components/Sketch'
import { fmtDuration, today } from '../lib/dates'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { Session } from '../lib/types'
import { addCoreToStrength } from './StrengthLog'

export const fmtSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min` : `${s} s`)

const PHASE = {
  prep: { label: 'Bereit machen', bg: '#b45309' },
  work: { label: 'Los', bg: '#15803d' },
  rest: { label: 'Pause', bg: '#1d4ed8' },
  side: { label: 'Seite wechseln', bg: '#0e7490' },
}
const MOB_WORK = '#0f766e' // Mobilität/Dehnen: ruhigeres Grün

/** Routine (Mobilität, Dehnen, Rumpf) mit Vorschau, Vollbild-Timer und Abschluss. */
/** intoStrength: Rumpf-Block fürs laufende Krafttraining, Ergebnis geht zurück ins Kraft-Log statt eigene Einheit. */
export function RoutineTimer({ id, intoStrength }: { id: string; intoStrength?: boolean }) {
  const { config } = useStore()
  const routine = [...CORE_ROUTINES, ...DEFAULT_ROUTINES, ...(config.mobilityRoutines ?? [])].find((r) => r.id === id)
  const [phase, setPhase] = useState<'preview' | 'run' | 'done'>('preview')
  const [startedAt, setStartedAt] = useState(0)
  const [endedAt, setEndedAt] = useState(0)
  const [doneItems, setDoneItems] = useState(0)

  if (!routine) return <div className="page"><p className="muted">Routine nicht gefunden.</p></div>
  if (phase === 'preview')
    return (
      <Preview
        r={routine}
        own={!!config.mobilityRoutines?.some((x) => x.id === id)}
        intoStrength={intoStrength}
        onStart={() => {
          setStartedAt(Date.now())
          setPhase('run')
        }}
      />
    )
  if (phase === 'run')
    return (
      <Runner
        r={routine}
        onEnd={(n) => {
          if (intoStrength) {
            addCoreToStrength(routine.id, n, Math.round((Date.now() - startedAt) / 1000))
            return go('kraft')
          }
          setDoneItems(n)
          setEndedAt(Date.now())
          setPhase('done')
        }}
      />
    )
  return <Finish r={routine} startedAt={startedAt} endedAt={endedAt} doneItems={doneItems} />
}

function buildSession(r: TimedRoutine, doneItems: number, startedAt: number, min: number, rpe: number, notes: string): Session {
  const start = new Date(startedAt)
  const core = r.kind === 'core'
  const s: Session = {
    id: newId(),
    date: today(),
    time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
    section: core ? 'climbing' : 'health',
    type: r.kind === 'core' ? 'strength' : r.kind,
    status: 'done',
    title: r.name.replace(/\s*\(\d+ min\)$/, ''),
    durationMin: min,
    rpe,
    intensity: core ? 'hard' : 'easy',
    source: 'app',
    exercises: r.items.map((x, i) => {
      const d = exDef(x.ex)
      return { name: d?.name ?? x.ex, code: x.ex, stravaType: d?.strava, durationSec: x.sec, sets: d?.perSide ? 2 : 1, done: i < doneItems }
    }),
  }
  if (notes) s.notes = notes
  return s
}

function Preview({ r, own, onStart, intoStrength }: { r: TimedRoutine; own: boolean; onStart: () => void; intoStrength?: boolean }) {
  const { save } = useStore()
  const [busy, setBusy] = useState(false)
  const quickSave = async () => {
    if (intoStrength) {
      addCoreToStrength(r.id, r.items.length, routineSec(r))
      return go('kraft')
    }
    setBusy(true)
    const s = buildSession(r, r.items.length, Date.now() - routineSec(r) * 1000, Math.round(routineSec(r) / 60), r.kind === 'core' ? 8 : 3, '')
    await save(s)
    go(`s/${encodeURIComponent(s.id)}`)
  }
  return (
    <div className="page tracker">
      <h2>{r.name}</h2>
      <p className="muted">
        {fmtSec(routineSec(r))} · {r.items.length} Übungen{r.kind === 'core' ? ` · ${r.items[0]?.sec} s Belastung / ${r.restSec} s Pause` : ''}
      </p>
      {r.note && <p className="hint">{r.note}</p>}
      <div className="routine-list">
        {r.items.map((x, i) => {
          const d = exDef(x.ex)
          if (!d) return null
          return (
            <div key={i} className="card routine-row">
              <Sketch {...sketchOf(d)} size={72} />
              <span>
                <b>
                  {i + 1}. {d.name}
                </b>
                <span className="muted">
                  {x.sec} s{d.perSide ? ' je Seite (rechts, dann links)' : ''}
                </span>
                <span className="sub">{d.cue}</span>
              </span>
            </div>
          )
        })}
      </div>
      {intoStrength && <p className="hint">Wird als Block in dein laufendes Krafttraining übernommen.</p>}
      <button className="trk-save" onClick={onStart}>
        ▶ Start mit Timer
      </button>
      <button className="btn" disabled={busy} onClick={quickSave}>
        {busy ? 'Speichere …' : intoStrength ? '✓ Ohne Timer ins Krafttraining übernehmen' : '✓ Ohne Timer als erledigt eintragen'}
      </button>
      {r.kind !== 'core' && (
        <button className="btn" onClick={() => go(`mobility/${r.id}`)}>
          {own ? 'Routine bearbeiten' : 'Kopieren und anpassen'}
        </button>
      )}
    </div>
  )
}

function Runner({ r, onEnd }: { r: TimedRoutine; onEnd: (doneItems: number) => void }) {
  const steps = useMemo(() => routineSteps(r), [r])
  const [idx, setIdx] = useState(0)
  const [endAt, setEndAt] = useState(() => Date.now() + steps[0].sec * 1000)
  const [pausedLeft, setPausedLeft] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const lastBeep = useRef(-1)
  useWakeLock(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [])

  const step = steps[idx]
  const left = pausedLeft ?? Math.max(0, (endAt - now) / 1000)
  const secLeft = Math.ceil(left)
  // Übung zählt als gemacht, sobald ihr letzter Arbeitsschritt vorbei ist
  const doneItems = (i: number) => new Set(steps.slice(0, i).filter((s, j) => s.kind === 'work' && steps.slice(j + 1).every((t) => t.item !== s.item || t.kind !== 'work')).map((s) => s.item)).size

  const goTo = (i: number) => {
    if (i >= steps.length) return onEnd(r.items.length)
    setIdx(i)
    setEndAt(Date.now() + steps[i].sec * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
  }

  useEffect(() => {
    if (pausedLeft !== null || !step) return
    if (secLeft <= 3 && secLeft >= 1 && lastBeep.current !== secLeft) {
      lastBeep.current = secLeft
      beep(660, 100)
    }
    if (left <= 0) {
      beep(step.kind === 'work' ? 440 : 990, 300)
      goTo(idx + 1)
    }
  })

  if (!step) return null
  const item = r.items[step.item ?? 0]
  const def = item && exDef(item.ex)
  const ph = PHASE[step.kind]
  const bg = step.kind === 'work' && r.kind !== 'core' ? MOB_WORK : ph.bg
  const progress = step.sec ? 1 - left / step.sec : 1
  const nextSide = step.kind === 'side' ? 'L' : step.kind !== 'work' && def?.perSide ? 'R' : undefined
  const itemNo = (step.item ?? 0) + 1

  return (
    <div className="hang-run routine-run" style={{ background: bg }}>
      <div className="hang-top">
        <span>{r.name}</span>
        <span>
          {itemNo}/{r.items.length}
        </span>
      </div>
      <div className="hang-phase">{step.kind === 'work' ? (r.kind === 'core' ? 'Los' : 'Halten / bewegen') : ph.label}</div>
      {def && (
        <div className="routine-ex">
          <Sketch {...sketchOf(def)} mirror={step.side === 'L' || nextSide === 'L' ? !sketchOf(def).mirror : sketchOf(def).mirror} size={220} className="big" />
          <b>
            {step.kind !== 'work' && 'Als Nächstes: '}
            {def.name}
          </b>
          {(step.side || nextSide) && <span className="routine-side">{(step.side ?? nextSide) === 'R' ? 'RECHTS' : 'LINKS'}</span>}
          <span className="routine-cue">{def.cue}</span>
        </div>
      )}
      <div className="hang-sec routine-sec">{secLeft}</div>
      <div className="hang-bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="hang-ctrl">
        <button onClick={() => (pausedLeft === null ? setPausedLeft(left) : (setEndAt(Date.now() + pausedLeft * 1000), setPausedLeft(null)))}>
          {pausedLeft === null ? '⏸ Pause' : '▶ Weiter'}
        </button>
        <button onClick={() => goTo(idx + 1)}>⏭ Weiter</button>
        <button className="stop" onClick={() => onEnd(doneItems(idx) + (step.kind === 'work' && progress > 0.8 ? 1 : 0))}>
          ■ Beenden
        </button>
      </div>
    </div>
  )
}

function Finish({ r, startedAt, endedAt, doneItems }: { r: TimedRoutine; startedAt: number; endedAt: number; doneItems: number }) {
  const { save } = useStore()
  const core = r.kind === 'core'
  const [rpe, setRpe] = useState(core ? 8 : 3)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000))
  const submit = async () => {
    setBusy(true)
    setErr('')
    const s = buildSession(r, doneItems, startedAt, min, rpe, notes)
    try {
      await save(s)
      go(`s/${encodeURIComponent(s.id)}`)
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }
  return (
    <div className="page tracker">
      <div className="trk-head">
        <b>{r.name}</b>
        <span className="trk-clock">{fmtDuration(min)}</span>
      </div>
      <div className="trk-kpis">
        <div>
          <b>
            {doneItems}/{r.items.length}
          </b>
          <span>Übungen</span>
        </div>
        <div>
          <b>{doneItems < r.items.length ? 'früher' : 'komplett'}</b>
          <span>beendet</span>
        </div>
        <div>
          <b>{fmtDuration(min)}</b>
          <span>Dauer</span>
        </div>
      </div>
      <div className="trk-label">Wie anstrengend? (RPE)</div>
      <div className="trk-rpe">
        {(core ? [5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5, 6]).map((n) => (
          <button key={n} className={rpe === n ? 'on' : ''} onClick={() => setRpe(n)}>
            {n}
          </button>
        ))}
      </div>
      <label>
        Notiz (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={core ? 'Was war schwer?' : 'Wo war es eng?'} />
      </label>
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Speichern'}
      </button>
      <button className="btn" onClick={() => go(core ? 'rumpf' : 'mobility')}>
        Verwerfen
      </button>
    </div>
  )
}
