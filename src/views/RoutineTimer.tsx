import { RpeInput } from '../components/Rating'
import { PainInput, painAreas, painOrNone } from '../components/PainInput'
import type { Pain } from '../lib/types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CORE_ROUTINES, DEFAULT_ROUTINES, MOB_REST_SEC, exDef, matchExercise, routineSec, routineSteps, sketchOf, type TimedRoutine } from '../lib/exercises'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { Sketch } from '../components/Sketch'
import { AnimatedSketch } from '../components/SketchAnim'
import { markWarm } from './FingerTrainer'
import { fmtDuration, today } from '../lib/dates'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { Session } from '../lib/types'
import { addCoreToStrength } from './StrengthLog'
import { readTimer, resumeState, writeTimer, type LiveTimer } from '../lib/live'

export const fmtSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min` : `${s} s`)

const PHASE = {
  prep: { label: 'Bereit machen', bg: '#b45309' },
  work: { label: 'Los', bg: '#15803d' },
  rest: { label: 'Pause', bg: '#1d4ed8' },
  side: { label: 'Seite wechseln', bg: '#0e7490' },
}
const LEAD_SEC = 10 // Vorbereitung vor einer wiederholten Übung, höchstens
const MOB_WORK = '#0f766e' // Mobilität/Dehnen: ruhigeres Grün

/** Routine (Mobilität, Dehnen, Rumpf) mit Vorschau, Vollbild-Timer und Abschluss. */
/** intoStrength: Rumpf-Block fürs laufende Krafttraining, Ergebnis geht zurück ins Kraft-Log statt eigene Einheit.
 *  then: Aufwärm-Routine vor einem anderen Training (z.B. "train/<id>"), danach direkt dorthin, ohne eigene Einheit. */
export function RoutineTimer({ id, intoStrength, planId, then }: { id: string; intoStrength?: boolean; planId?: string; then?: string }) {
  const { config, get } = useStore()
  const plan = planId ? get(planId) : undefined
  const routine = plan ? routineFromSession(plan) : [...CORE_ROUTINES, ...DEFAULT_ROUTINES, ...(config.mobilityRoutines ?? [])].find((r) => r.id === id)
  const route = `routine/${id}${intoStrength ? '?kraft=1' : planId ? `?plan=${encodeURIComponent(planId)}` : then ? `?then=${encodeURIComponent(then)}` : ''}`
  // Laufende Routine (z.B. nach Wechsel in den Kalender) wieder aufnehmen
  const [saved] = useState(() => readTimer('routine', route))
  const [phase, setPhase] = useState<'preview' | 'run' | 'done'>(saved?.phase ?? 'preview')
  const [startedAt, setStartedAt] = useState(saved?.startedAt ?? 0)
  const [endedAt, setEndedAt] = useState((saved?.data?.endedAt as number) ?? 0)
  const [doneItems, setDoneItems] = useState((saved?.data?.doneItems as number) ?? 0)
  // Extra-Runden je Übung (Position in der Routine), für die gespeicherten Sätze
  const [rounds, setRounds] = useState((saved?.data?.rounds as Rounds) ?? {})
  const [notes, setNotes] = useState('')
  const [init, setInit] = useState<RunState | undefined>(() => saved ?? undefined)
  const base = (sub: string) => ({ route, title: routine?.name ?? 'Routine', icon: routine?.kind === 'core' ? '💪' : '🧘', startedAt: startedAt || Date.now(), sub })

  if (!routine) return <div className="page"><p className="muted">Routine nicht gefunden.</p></div>
  if (phase === 'preview')
    return (
      <Preview
        r={routine}
        own={!!config.mobilityRoutines?.some((x) => x.id === id)}
        intoStrength={intoStrength}
        plan={plan}
        then={then}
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
        init={init}
        initDone={doneItems}
        initRounds={rounds}
        onState={(st, sub, data) => writeTimer('routine', { ...base(sub), phase: 'run', ...st, data })}
        onEnd={(n, st, rds) => {
          if (intoStrength) {
            writeTimer('routine', null)
            addCoreToStrength(routine.id, n, Math.round((Date.now() - startedAt) / 1000))
            return go('kraft')
          }
          if (then) {
            writeTimer('routine', null)
            markWarm(then)
            return go(then)
          }
          const end = Date.now()
          setDoneItems(n)
          setRounds(rds)
          setInit(st)
          setEndedAt(end)
          setPhase('done')
          writeTimer('routine', { ...base(`${n}/${routine.items.length} Übungen`), phase: 'done', ...st, data: { doneItems: n, endedAt: end, rounds: rds } })
        }}
      />
    )
  return (
    <Finish
      r={routine}
      startedAt={startedAt}
      endedAt={endedAt}
      doneItems={doneItems}
      rounds={rounds}
      notes={notes}
      setNotes={setNotes}
      plan={plan}
      onResume={() => setPhase('run')}
    />
  )
}

/** Geplante Einheit mit Zeitübungen als Timer-Routine. */
function routineFromSession(s: Session): TimedRoutine {
  const core = s.type === 'strength' || /rumpf/i.test(s.title)
  return {
    id: `plan-${s.id}`,
    name: s.title,
    kind: core ? 'core' : s.type === 'stretch' ? 'stretch' : 'mobility',
    note: s.notes,
    restSec: core ? 15 : MOB_REST_SEC,
    items: (s.exercises ?? []).map((e) => ({
      ex: (e.code && exDef(e.code) ? e.code : matchExercise(e.name)?.id) ?? e.name,
      sec: e.durationSec ?? 45,
      name: e.name,
      perSide: e.sets === 2,
    })),
  }
}

const itemName = (x: { ex: string; name?: string }) => x.name ?? exDef(x.ex)?.name ?? x.ex

function buildSession(r: TimedRoutine, doneItems: number, rounds: Rounds, startedAt: number, min: number, rpe: number | undefined, notes: string, plan?: Session): Session {
  const start = new Date(startedAt)
  const core = r.kind === 'core'
  const s: Session = {
    ...(plan ?? {}),
    id: plan?.id ?? newId(),
    date: today(),
    time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
    section: plan?.section ?? (core ? 'climbing' : 'health'),
    type: plan?.type ?? (r.kind === 'core' ? 'strength' : r.kind),
    status: 'done',
    title: plan?.title ?? r.name.replace(/\s*\(\d+ min\)$/, ''),
    durationMin: min,
    rpe,
    intensity: plan?.intensity ?? (core ? 'hard' : 'easy'),
    source: plan?.source ?? 'app',
    exercises: r.items.map((x, i) => {
      const d = exDef(x.ex)
      return { name: itemName(x), ...(d ? { code: x.ex, stravaType: d.strava } : {}), durationSec: x.sec, sets: ((d?.perSide ?? x.perSide) ? 2 : 1) * Math.max(1, rounds[i] ?? 1), done: i < doneItems }
    }),
  }
  if (notes) s.notes = [plan?.notes, notes].filter(Boolean).join('\n')
  return s
}

function Preview({ r, own, onStart, intoStrength, plan, then }: { r: TimedRoutine; own: boolean; onStart: () => void; intoStrength?: boolean; plan?: Session; then?: string }) {
  const { save } = useStore()
  const [busy, setBusy] = useState(false)
  const quickSave = async () => {
    if (intoStrength) {
      addCoreToStrength(r.id, r.items.length, routineSec(r))
      return go('kraft')
    }
    setBusy(true)
    const s = buildSession(r, r.items.length, {}, Date.now() - routineSec(r) * 1000, Math.round(routineSec(r) / 60), undefined, '', plan)
    await save(s, plan)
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
          return (
            <div key={i} className="card routine-row">
              {d && <Sketch {...sketchOf(d)} size={72} />}
              <span>
                <b>
                  {i + 1}. {itemName(x)}
                </b>
                <span className="muted">
                  {x.sec} s{(d?.perSide ?? x.perSide) ? ' je Seite (rechts, dann links)' : ''}
                </span>
                {d && <span className="sub">{d.cue}</span>}
              </span>
            </div>
          )
        })}
      </div>
      {intoStrength && <p className="hint">Wird als Block in dein laufendes Krafttraining übernommen.</p>}
      {then && <p className="hint">Danach geht es direkt weiter zum Fingertraining. Die Routine wird nicht als eigene Einheit gespeichert.</p>}
      <button className="trk-save" onClick={onStart}>
        ▶ Start mit Timer
      </button>
      {then ? (
        <button className="btn" onClick={() => (markWarm(then), go(then))}>
          Schon aufgewärmt → weiter zum Training
        </button>
      ) : (
        <button className="btn" disabled={busy} onClick={quickSave}>
          {busy ? 'Speichere …' : intoStrength ? '✓ Ohne Timer ins Krafttraining übernehmen' : '✓ Ohne Timer als erledigt eintragen'}
        </button>
      )}
      {r.kind !== 'core' && !plan && !then && (
        <button className="btn" onClick={() => go(`mobility/${r.id}`)}>
          {own ? 'Routine bearbeiten' : 'Kopieren und anpassen'}
        </button>
      )}
    </div>
  )
}

type RunState = Pick<LiveTimer, 'idx' | 'endAt' | 'pausedLeft'>
/** Wie oft eine Übung (Position in der Routine) ganz durchlief. */
type Rounds = Record<number, number>

function Runner({
  r,
  onEnd,
  init,
  initDone,
  initRounds,
  onState,
}: {
  r: TimedRoutine
  onEnd: (doneItems: number, st: RunState, rounds: Rounds) => void
  init?: RunState
  initDone: number
  initRounds: Rounds
  onState: (st: RunState, sub: string, data: Record<string, unknown>) => void
}) {
  const steps = useMemo(() => routineSteps(r), [r])
  const [first] = useState<RunState>(() => (init ? resumeState(init, (i) => steps[i]?.sec) : { idx: 0, endAt: Date.now() + steps[0].sec * 1000, pausedLeft: null }))
  const [idx, setIdx] = useState(first.idx)
  const [endAt, setEndAt] = useState(first.endAt)
  const [pausedLeft, setPausedLeft] = useState<number | null>(first.pausedLeft)
  const [now, setNow] = useState(() => Date.now())
  // Schon Gemachtes zählt weiter, auch wenn man für eine Wiederholung zurückspringt
  const [doneMin, setDoneMin] = useState(initDone)
  const [rounds, setRounds] = useState(initRounds)
  const lastBeep = useRef(-1)
  useWakeLock(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [])

  const step = steps[idx]
  const left = pausedLeft ?? Math.max(0, (endAt - now) / 1000)
  const secLeft = Math.ceil(left)
  const report = useRef(onState)
  report.current = onState
  const itemNow = (step?.item ?? 0) + 1
  useEffect(() => {
    report.current({ idx, endAt, pausedLeft }, `Übung ${itemNow}/${r.items.length}`, { doneItems: doneMin, rounds })
  }, [idx, endAt, pausedLeft, itemNow, r.items.length, doneMin, rounds])
  // Übung zählt als gemacht, sobald ihr letzter Arbeitsschritt vorbei ist
  const doneItems = (i: number) => new Set(steps.slice(0, i).filter((s, j) => s.kind === 'work' && steps.slice(j + 1).every((t) => t.item !== s.item || t.kind !== 'work')).map((s) => s.item)).size

  const goTo = (i: number, maxSec = Infinity) => {
    // Letzter Arbeitsschritt der Übung (fast) ganz gemacht: Runde zählen
    const full = i === idx + 1 && step.kind === 'work' && step.item !== undefined && steps[i]?.item !== step.item && left <= step.sec * 0.2
    const nextRounds = full ? { ...rounds, [step.item!]: (rounds[step.item!] ?? 0) + 1 } : rounds
    if (full) setRounds(nextRounds)
    if (i >= steps.length) {
      // «Fortsetzen» nach dem Ende beginnt angehalten vor der letzten Übung
      const last = leadIn(r.items.length - 1)
      return onEnd(r.items.length, { idx: last, endAt: Date.now(), pausedLeft: Math.min(steps[last].sec, LEAD_SEC) }, nextRounds)
    }
    setIdx(i)
    setEndAt(Date.now() + Math.min(steps[i].sec, maxSec) * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
  }
  /** Schritt, mit dem eine Übung beginnt: kurze Vorbereitung davor, sonst gleich die Übung. */
  const leadIn = (it: number) => {
    const w = steps.findIndex((s) => s.kind === 'work' && s.item === it)
    return w > 0 && steps[w - 1].kind !== 'work' ? w - 1 : w
  }
  // Wiederholen: während der Übung diese, in der Pause danach die eben gemachte
  const redoItem = !step ? -1 : step.kind === 'work' || step.kind === 'side' ? (step.item ?? 0) : idx > 0 ? (step.item ?? 0) - 1 : -1
  const redo = () => {
    setDoneMin((d) => Math.max(d, doneItems(idx)))
    goTo(leadIn(redoItem), LEAD_SEC)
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
  const perSide = def?.perSide ?? item?.perSide
  const ph = PHASE[step.kind]
  const bg = step.kind === 'work' && r.kind !== 'core' ? MOB_WORK : ph.bg
  const progress = step.sec ? 1 - left / step.sec : 1
  const nextSide = step.kind === 'side' ? 'L' : step.kind !== 'work' && perSide ? 'R' : undefined
  const itemNo = (step.item ?? 0) + 1
  const afterIdx = step.kind === 'work' ? steps.slice(idx + 1).find((t) => t.item !== undefined && t.item !== step.item)?.item : undefined
  const after = afterIdx !== undefined ? r.items[afterIdx] : undefined

  return (
    <div className="hang-run routine-run" style={{ background: bg }}>
      <div className="hang-top">
        <span>{r.name}</span>
        <span>
          {itemNo}/{r.items.length}
        </span>
      </div>
      <WorkoutProgress dark items={r.items.map((x, i) => ({ label: itemName(x), total: 1, done: i < Math.max(step.item ?? 0, doneMin) ? 1 : 0 }))} current={step.item ?? 0} />
      <div className="hang-phase">{step.kind === 'work' ? (r.kind === 'core' ? 'Los' : 'Halten / bewegen') : ph.label}</div>
      {item && (
        <div className="routine-ex">
          {/* key: bei der nächsten Übung wieder mit dem Bild beginnen */}
          {def && <AnimatedSketch key={step.item} still {...sketchOf(def)} mirror={step.side === 'L' || nextSide === 'L' ? !sketchOf(def).mirror : sketchOf(def).mirror} size={220} className="big" />}
          <b>
            {step.kind !== 'work' && 'Als Nächstes: '}
            {itemName(item)}
          </b>
          {(step.side || nextSide) && <span className="routine-side">{(step.side ?? nextSide) === 'R' ? 'RECHTS' : 'LINKS'}</span>}
          {def && <span className="routine-cue">{def.cue}</span>}
          {after && <span className="wo-next">Danach: {itemName(after)}</span>}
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
        <button onClick={redo} disabled={redoItem < 0} aria-label={redoItem < 0 ? 'Übung wiederholen' : `${itemName(r.items[redoItem])} wiederholen`}>
          ↺ Wiederholen
        </button>
        <button
          className="stop"
          onClick={() => onEnd(Math.max(doneMin, doneItems(idx) + (step.kind === 'work' && step.side !== 'R' && progress > 0.8 ? 1 : 0)), { idx, endAt, pausedLeft: left }, rounds)}
        >
          ■ Beenden
        </button>
      </div>
    </div>
  )
}

function Finish({
  r,
  startedAt,
  endedAt,
  doneItems,
  rounds,
  notes,
  setNotes,
  plan,
  onResume,
}: {
  r: TimedRoutine
  startedAt: number
  endedAt: number
  doneItems: number
  rounds: Rounds
  notes: string
  setNotes: (s: string) => void
  plan?: Session
  onResume: () => void
}) {
  const { save } = useStore()
  const core = r.kind === 'core'
  const [rpe, setRpe] = useState<number>()
  const [pain, setPain] = useState<Pain>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000))
  const submit = async () => {
    setBusy(true)
    setErr('')
    const s = { ...buildSession(r, doneItems, rounds, startedAt, min, rpe, notes, plan), ...painOrNone(pain) }
    try {
      await save(s, plan)
      writeTimer('routine', null)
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
      <RpeInput value={rpe} onChange={setRpe} from={1} />
      {plan && <PainInput areas={painAreas(plan)} value={pain} onChange={setPain} />}
      <label>
        Notiz (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={core ? 'Was war schwer?' : 'Wo war es eng?'} />
      </label>
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Speichern'}
      </button>
      <button className="btn" disabled={busy} onClick={onResume}>
        ▶ Training fortsetzen
      </button>
      <button className="btn" onClick={() => (writeTimer('routine', null), go(core ? 'rumpf' : 'mobility'))}>
        Verwerfen
      </button>
    </div>
  )
}
