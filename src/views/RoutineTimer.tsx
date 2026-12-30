import { NoteField } from '../components/NoteField'
import { RpeInput } from '../components/Rating'
import { PainInput, PainScale, painAreas, painOrNone } from '../components/PainInput'
import type { Pain } from '../lib/types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CORE_ROUTINES, DEFAULT_ROUTINES, exDef, isPerSide, routineSec, routineSteps, sketchOf, type TimedRoutine, type TimerStep } from '../lib/exercises'
import { addWork, doneCount, fullLog, itemName, loggedExercise, routineFromSession, workDone, type WorkLog } from '../lib/routine'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { Sketch } from '../components/Sketch'
import { AnimatedSketch } from '../components/SketchAnim'
import { markWarm } from './FingerTrainer'
import { fmtDuration, today } from '../lib/dates'
import { beatAt, beatShort } from '../lib/planText'
import { useWakeLock } from '../lib/progressor'
import { beep, say, unlockSound } from '../lib/sound'
import { lastComment } from '../lib/sets'
import { adapted, type StartOptions } from '../lib/workout'
import { LastComment } from '../components/LastComment'
import { TimerControls } from '../components/TimerControls'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { Session } from '../lib/types'
import { addCoreToStrength, Sheet } from './StrengthLog'
import { readTimer, resumeState, writeTimer, type LiveTimer } from '../lib/live'

export const fmtSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min` : `${s} s`)

const PHASE = {
  prep: { label: 'Bereit machen', bg: '#b45309' },
  work: { label: 'Los', bg: '#15803d' },
  rest: { label: 'Pause', bg: '#1d4ed8' },
  side: { label: 'Seite wechseln', bg: '#0e7490' },
  set: { label: 'Satzpause', bg: '#1d4ed8' },
  wait: { label: 'Nächste Übung', bg: '#334155' },
}
const REMIND_SEC = 60 // «Weiter» vergessen: einmal leise erinnern
const SLIM_SEC = 5 // so lange ist das Bild gross, danach zählt das Kommando
const LEAD_SEC = 10 // Vorbereitung vor einer wiederholten Übung, höchstens
const MOB_WORK = '#0f766e' // Mobilität/Dehnen: ruhigeres Grün

/** Routine (Mobilität, Dehnen, Rumpf) mit Vorschau, Vollbild-Timer und Abschluss. */
/** intoStrength: Rumpf-Block fürs laufende Krafttraining, Ergebnis geht zurück ins Kraft-Log statt eigene Einheit.
 *  then: Aufwärm-Routine vor einem anderen Training (z.B. "train/<id>"), danach direkt dorthin, ohne eigene Einheit. */
export function RoutineTimer({ id, intoStrength, planId, then, options, query }: { id: string; intoStrength?: boolean; planId?: string; then?: string; options?: StartOptions; query?: string }) {
  const { config, get } = useStore()
  const stored = planId ? get(planId) : undefined
  const plan = stored && adapted(stored, options ?? {})
  const routine = plan ? routineFromSession(plan) : [...CORE_ROUTINES, ...DEFAULT_ROUTINES, ...(config.mobilityRoutines ?? [])].find((r) => r.id === id)
  const route = `routine/${id}${intoStrength ? '?kraft=1' : planId ? `?${query}` : then ? `?then=${encodeURIComponent(then)}` : ''}`
  // Laufende Routine (z.B. nach Wechsel in den Kalender) wieder aufnehmen
  const [saved] = useState(() => readTimer('routine', route))
  const [phase, setPhase] = useState<'preview' | 'run' | 'done'>(saved?.phase ?? 'preview')
  const [startedAt, setStartedAt] = useState(saved?.startedAt ?? 0)
  const [endedAt, setEndedAt] = useState((saved?.data?.endedAt as number) ?? 0)
  // Gemachte Sätze; tail = beim Beenden angefangener Satz, läuft er nach «Fortsetzen» weiter, zählt er erst dann
  const [log, setLog] = useState<WorkLog[]>(() => (saved?.data?.log as WorkLog[]) ?? (routine ? fullLog(routine, (saved?.data?.doneItems as number) ?? 0) : []))
  const [tail, setTail] = useState(saved?.data?.tail as WorkLog | undefined)
  const [pains, setPains] = useState<Record<number, number>>(() => (saved?.data?.pains as Record<number, number>) ?? {})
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
          unlockSound()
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
        initLog={log}
        pains={pains}
        onPain={(i, v) => setPains(({ [i]: _, ...rest }) => (v === undefined ? rest : { ...rest, [i]: v }))}
        onState={(st, sub, data) => writeTimer('routine', { ...base(sub), phase: 'run', ...st, data: { ...data, pains } })}
        onEnd={(st, lg, tl) => {
          const n = doneCount(addWork(lg, tl))
          if (intoStrength) {
            writeTimer('routine', null)
            addCoreToStrength(routine.id, n, Math.round((Date.now() - startedAt) / 1000), addWork(lg, tl))
            return go('kraft')
          }
          if (then) {
            writeTimer('routine', null)
            markWarm(then)
            return go(then)
          }
          const end = Date.now()
          setLog(lg)
          setTail(tl)
          setInit(st)
          setEndedAt(end)
          setPhase('done')
          writeTimer('routine', { ...base(`${n}/${routine.items.length} Übungen`), phase: 'done', ...st, data: { log: lg, tail: tl, endedAt: end, pains } })
        }}
      />
    )
  return (
    <Finish
      r={routine}
      startedAt={startedAt}
      endedAt={endedAt}
      log={addWork(log, tail)}
      pains={pains}
      notes={notes}
      setNotes={setNotes}
      plan={plan}
      stored={stored}
      onResume={() => setPhase('run')}
    />
  )
}

function buildSession(r: TimedRoutine, log: WorkLog[], startedAt: number, min: number, rpe: number | undefined, notes: string, plan?: Session, pains: Record<number, number> = {}): Session {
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
    exercises: r.items.map((x, i) => ({ ...loggedExercise(x, i, log), ...(pains[i] !== undefined ? { pain: pains[i] } : {}) })),
  }
  if (notes.trim()) s.comment = notes.trim()
  delete s.short // der Rest des Plans bleibt, die Kurzfassung hat ihren Zweck erfüllt
  return s
}

function Preview({ r, own, onStart, intoStrength, plan, then }: { r: TimedRoutine; own: boolean; onStart: () => void; intoStrength?: boolean; plan?: Session; then?: string }) {
  const { save, get, sessions } = useStore()
  const [busy, setBusy] = useState(false)
  const quickSave = async () => {
    if (intoStrength) {
      addCoreToStrength(r.id, r.items.length, routineSec(r))
      return go('kraft')
    }
    setBusy(true)
    const s = buildSession(r, fullLog(r), Date.now() - routineSec(r) * 1000, Math.round(routineSec(r) / 60), undefined, '', plan)
    await save(s, plan && get(plan.id))
    go(`s/${encodeURIComponent(s.id)}`)
  }
  return (
    <div className="page tracker">
      <h2>
        {r.name}
        {plan?.shortened && <small className="muted"> · Kurzfassung</small>}
      </h2>
      {plan && <LastComment c={lastComment(sessions, plan)} />}
      <p className="muted">
        {fmtSec(routineSec(r))} · {r.items.length} Übungen{r.kind === 'core' ? ` · ${r.items[0]?.sec} s Belastung / ${r.restSec} s Pause` : ''}
      </p>
      {r.note && <p className="hint pre">{r.note}</p>}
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
                  {(x.sets ?? 1) > 1 ? `${x.sets} × ` : ''}{x.sec} s{isPerSide(x) ? ' je Seite (rechts, dann links)' : ''}
                </span>
                {(x.note ?? d?.cue) && <span className="sub">{x.note ?? d?.cue}</span>}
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

function Runner({
  r,
  onEnd,
  init,
  initLog,
  onState,
  pains,
  onPain,
}: {
  pains: Record<number, number>
  onPain: (item: number, v: number | undefined) => void
  r: TimedRoutine
  onEnd: (st: RunState, log: WorkLog[], tail?: WorkLog) => void
  init?: RunState
  initLog: WorkLog[]
  onState: (st: RunState, sub: string, data: Record<string, unknown>) => void
}) {
  const steps = useMemo(() => routineSteps(r), [r])
  const [first] = useState<RunState>(() => (init ? resume(init, steps) : { idx: 0, endAt: Date.now() + steps[0].sec * 1000, pausedLeft: null }))
  const [idx, setIdx] = useState(Math.min(first.idx, steps.length - 1)) // Plan könnte inzwischen kürzer sein
  const [endAt, setEndAt] = useState(first.endAt)
  const [pausedLeft, setPausedLeft] = useState<number | null>(first.pausedLeft)
  const [now, setNow] = useState(() => Date.now())
  const [log, setLog] = useState(() => {
    // Satz lief zu Ende, während die Ansicht zu war
    const w = init && first.idx > init.idx && steps[init.idx]?.kind === 'work' ? workDone(steps[init.idx], 0) : undefined
    return addWork(initLog, w)
  })
  const lastBeep = useRef(-1)
  useWakeLock(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [])

  const step = steps[idx]
  const waiting = step?.kind === 'wait'
  const [hurts, setHurts] = useState(false)
  const left = pausedLeft ?? Math.max(0, (endAt - now) / 1000)
  const secLeft = Math.ceil(left)
  const report = useRef(onState)
  report.current = onState
  const itemNow = (step?.item ?? 0) + 1
  useEffect(() => {
    report.current({ idx, endAt, pausedLeft }, `Übung ${itemNow}/${r.items.length}`, { log })
  }, [idx, endAt, pausedLeft, itemNow, r.items.length, log, pains])

  /** Vor einem wiederholten Satz: 10 s Vorbereitung, bzw. die kürzere Pause der Routine. */
  const leadSec = (i: number) => (steps[i].kind === 'prep' ? LEAD_SEC : Math.min(steps[i].sec, LEAD_SEC))
  const goTo = (i: number, sec = steps[i]?.sec) => {
    // Beim Weitergehen zählt die gemachte Zeit, auch wenn der Satz vorzeitig endet
    const w = i === idx + 1 && step.kind === 'work' ? workDone(step, left) : undefined
    const nextLog = addWork(log, w)
    if (w) setLog(nextLog)
    if (i >= steps.length) {
      // «Fortsetzen» nach dem Ende beginnt angehalten vor dem letzten Satz
      const last = leadIn(steps.length - 1)
      return onEnd({ idx: last, endAt: Date.now(), pausedLeft: leadSec(last) }, nextLog)
    }
    setIdx(i)
    setEndAt(Date.now() + sec * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
  }
  /** Schritt, mit dem der Satz (oder die ganze Übung) von Schritt k beginnt: kurze Vorbereitung davor, sonst gleich der Satz. */
  const leadIn = (k: number, whole = false) => {
    const w = steps.findIndex((s) => s.kind === 'work' && s.item === steps[k].item && (whole || s.set === steps[k].set))
    return w > 0 && steps[w - 1].kind !== 'work' ? w - 1 : w
  }
  // Wiederholen wie im Fingertraining: laufender bzw. eben gemachter Satz oder ganze Übung, der alte Durchgang wird gelöscht
  const redoIdx = steps.findLastIndex((s, i) => i <= idx && s.kind === 'work')
  // Schmerz gehört zur laufenden oder eben gemachten Übung, nicht zur nächsten
  const hurtItem = steps[redoIdx < 0 ? idx : redoIdx]?.item ?? 0
  const redoName = redoIdx < 0 ? '' : `${itemName(r.items[steps[redoIdx].item!])}: `
  const redo = (whole: boolean) => {
    const { item, set } = steps[redoIdx]
    const to = leadIn(redoIdx, whole)
    goTo(to, steps[to].kind === 'work' ? steps[to].sec : leadSec(to))
    setLog(log.filter((l) => l.item !== item || (!whole && l.set !== set)))
  }

  const skip = () => {
    if (!waiting) return goTo(idx + 1)
    // Übung ganz auslassen: bis zur übernächsten Übung, sonst Schluss
    const n = steps.findIndex((s, i) => i > idx && s.item !== step.item)
    goTo(n < 0 ? steps.length : n)
  }
  const waited = waiting ? (now - endAt) / 1000 + step.sec : 0
  const beat = step?.kind === 'work' && r.items[step.item!].rhythm ? beatAt(r.items[step.item!].rhythm!, step.sec - left) : undefined

  // Ansagen und Töne beim Wechsel innerhalb des Satzes
  const heard = useRef('')
  useEffect(() => {
    if (!step || pausedLeft !== null) return
    const x = r.items[step.item ?? 0]
    const side = step.side ?? (step.kind !== 'work' ? steps[idx + 1]?.side : undefined)
    const sideText = side ? (side === 'R' ? 'Rechts. ' : 'Links. ') : ''
    const key = `${idx}:${beat?.n ?? ''}`
    if (heard.current === key || left <= 0) return
    const first = !heard.current.startsWith(`${idx}:`)
    heard.current = key
    if (first && (step.kind === 'wait' || (step.kind === 'prep' && !idx))) say(`${sideText}${itemName(x).replace(/\s*(links|rechts)$/i, '')}`)
    else if (first && (step.kind === 'side' || step.kind === 'rest')) say(step.kind === 'side' ? sideText : `${sideText}${itemName(x)}`)
    else if (beat) {
      if (!first) beep(beat.i ? 660 : 990, 180)
      say(beatShort(x.rhythm![beat.i]))
    }
  })
  const reminded = useRef(-1)

  useEffect(() => {
    if (pausedLeft !== null || !step) return
    if (waiting) {
      if (waited >= REMIND_SEC && waited < REMIND_SEC + 5 && reminded.current !== idx) {
        reminded.current = idx
        beep(660, 250, 0.4)
      }
      return
    }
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
  const slim = step.kind === 'work' && step.sec - left > SLIM_SEC && pausedLeft === null
  const togglePause = () => {
    if (pausedLeft === null) return setPausedLeft(left)
    unlockSound()
    setEndAt(Date.now() + pausedLeft * 1000)
    setPausedLeft(null)
  }
  // Die Wartezeit auf «Weiter» ist offen und zählt nicht mit
  const minLeft = Math.ceil((steps.slice(idx + 1).reduce((a, s) => a + (s.kind === 'wait' ? 0 : s.sec), 0) + (waiting ? 0 : left)) / 60)
  const item = r.items[step.item ?? 0]
  const def = item && exDef(item.ex)
  const ph = PHASE[step.kind]
  const bg = step.kind === 'work' && r.kind !== 'core' ? MOB_WORK : ph.bg
  const progress = step.sec ? 1 - left / step.sec : 1
  const nextSide = step.kind !== 'work' ? steps[idx + 1]?.side : undefined
  const afterIdx = step.kind === 'work' ? steps.slice(idx + 1).find((t) => t.item !== undefined && t.item !== step.item)?.item : undefined
  const after = afterIdx !== undefined ? r.items[afterIdx] : undefined
  const hint = item?.note ?? def?.cue
  const beats = item?.rhythm

  return (
    // Antippen irgendwo pausiert, ausser auf Tasten, dem Bild (startet die Bewegung) und in offenen Fenstern
    <div className={`hang-run routine-run ${slim ? 'slim' : ''}`} style={{ background: bg }} onClick={(e) => !waiting && !hurts && !(e.target as Element).closest('button, .sheet, .timer-ctrl') && togglePause()}>
      <div className="hang-top">
        <span>{r.name}</span>
        <span>{minLeft > 1 ? `noch ${minLeft} min` : 'letzte Minute'}</span>
      </div>
      <WorkoutProgress dark items={r.items.map((x, i) => ({ label: itemName(x), total: x.sets ?? 1, done: i < (step.item ?? 0) ? (x.sets ?? 1) : i === step.item ? (step.set ?? 0) : 0 }))} current={step.item ?? 0} />
      <div className={`hang-phase ${beat ? 'beat' : ''}`} aria-live="polite">{beat ? beats![beat.i].text : step.kind === 'work' ? (r.kind === 'core' ? 'Los' : 'Halten / bewegen') : ph.label}</div>
      {item && (
        <div className="routine-ex">
          {/* key: bei der nächsten Übung wieder mit dem Bild beginnen */}
          {def && <AnimatedSketch key={step.item} still {...sketchOf(def)} mirror={step.side === 'L' || nextSide === 'L' ? !sketchOf(def).mirror : sketchOf(def).mirror} size={220} className="big" />}
          <b>
            {step.kind !== 'work' && !waiting && 'Als Nächstes: '}
            {itemName(item)}
          </b>
          {(step.side || nextSide) && <span className="routine-side">{(step.side ?? nextSide) === 'R' ? 'RECHTS' : 'LINKS'}</span>}
          {waiting && (
            <span className="routine-dose">
              {(item.sets ?? 1) > 1 ? `${item.sets} × ` : ''}
              {item.sec} s{isPerSide(item) ? ' je Seite' : ''}
              {beats ? ` · ${beats.map((b) => `${b.sec} s ${beatShort(b)}`).join(', ')}` : ''}
            </span>
          )}
          {hint && (!beat || r.kind === 'core') && <span className={`routine-cue ${waiting ? 'full' : ''}`}>{hint}</span>}
          {after && <span className="wo-next">Danach: {itemName(after)}</span>}
        </div>
      )}
      {!waiting && (
        <>
          <div className="hang-sec routine-sec">{beat ? Math.ceil(beat.left) : secLeft}</div>
          <div className="hang-bar">
            <i style={{ width: `${progress * 100}%` }} />
          </div>
          {!beat && <small className="tap-hint">{pausedLeft !== null ? 'Angehalten, antippen zum Weitermachen' : 'Antippen zum Anhalten'}</small>}
          {beat && <small className="beat-total">Satz: noch {secLeft} s</small>}
        </>
      )}
      <TimerControls
        paused={pausedLeft !== null}
        main={waiting ? { label: 'Weiter', onClick: () => goTo(idx + 1) } : undefined}
        onPause={togglePause}
        onResume={togglePause}
        onSkip={skip}
        more={[
          { label: '↺ Satz', aria: `${redoName}Satz wiederholen`, onClick: () => redo(false), disabled: redoIdx < 0 },
          { label: '⏮ Übung', aria: `${redoName}Übung wiederholen`, onClick: () => redo(true), disabled: redoIdx < 0 },
          { label: 'Schmerzt', onClick: () => (pausedLeft === null && !waiting && setPausedLeft(left), setHurts(true)) },
          { label: 'Beenden', onClick: () => onEnd(waiting ? { idx, endAt, pausedLeft: null } : { idx, endAt, pausedLeft: left }, log, step.kind === 'work' ? workDone(step, left) : undefined) },
        ]}
      />
      {hurts && (
        <Sheet title={itemName(r.items[hurtItem])} onClose={() => setHurts(false)}>
          <PainScale label="Schmerz bei dieser Übung" value={pains[hurtItem]} onChange={(v) => onPain(hurtItem, v)} />
          <button className="btn primary" onClick={() => setHurts(false)}>
            Fertig
          </button>
        </Sheet>
      )}
    </div>
  )
}

/** Zurück im Timer: vor einer neuen Übung wartet er ohnehin, sonst wie bei allen Timern. */
function resume(st: RunState, steps: TimerStep[]): RunState {
  const wait = (idx: number): RunState => ({ idx, endAt: Date.now() + steps[idx].sec * 1000, pausedLeft: null })
  if (steps[st.idx]?.kind === 'wait') return wait(st.idx)
  const next = resumeState(st, (i) => steps[i]?.sec)
  return steps[next.idx]?.kind === 'wait' ? wait(next.idx) : next
}

function Finish({
  r,
  startedAt,
  endedAt,
  log,
  notes,
  setNotes,
  plan,
  stored,
  pains,
  onResume,
}: {
  stored?: Session
  pains: Record<number, number>
  r: TimedRoutine
  startedAt: number
  endedAt: number
  log: WorkLog[]
  notes: string
  setNotes: (s: string) => void
  plan?: Session
  onResume: () => void
}) {
  const { save } = useStore()
  const core = r.kind === 'core'
  const doneItems = doneCount(log)
  const [share, setShare] = useState(false)
  const [rpe, setRpe] = useState<number>()
  const [pain, setPain] = useState<Pain>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000))
  const submit = async () => {
    setBusy(true)
    setErr('')
    const s = { ...buildSession(r, log, startedAt, min, rpe, notes, plan, pains), ...painOrNone(pain), ...(share && notes.trim() ? { stravaNote: true } : {}) }
    try {
      await save(s, stored)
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
      <NoteField value={notes} onChange={setNotes} placeholder={core ? 'Was war schwer?' : 'Wo war es eng?'} share={share} onShare={setShare} />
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
