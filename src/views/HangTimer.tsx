import { NoteField } from '../components/NoteField'
import { TimerControls } from '../components/TimerControls'
import { unlockSound } from '../lib/sound'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clockOf, fmtDuration, toISO } from '../lib/dates'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { PainInput, painOrNone } from '../components/PainInput'
import { Rating, ratingOf } from '../components/Rating'
import type { FingerBlock, Pain, Session } from '../lib/types'
import { resolveBlocks } from '../lib/fingerProfile'
import { GripSketch } from '../components/GripSketch'
import { blockSummary } from './SessionDetail'
import { HANG_DRAFT } from './FingerTrainer'
import { SKIP_LEAD_SEC, SOON_SEC, SWITCH, buildSteps, loadFor } from '../lib/fingerSteps'
import { readTimer, resumeState, writeTimer, type LiveTimer } from '../lib/live'
import { useLandscape } from '../lib/landscape'

// Hangboard-Timer ohne Messgerät: Zusatzgewicht je Block, Vollbild in Phasenfarbe, früh beenden, Ausführung bewerten.

const PHASE = {
  prep: { label: 'Bereit machen', bg: '#b45309' },
  work: { label: 'Hängen', bg: '#15803d' },
  rest: { label: 'Pause', bg: '#1d4ed8' },
  long: { label: 'Satzpause', bg: '#6d28d9' },
  switch: { label: 'Hand wechseln', bg: '#0e7490' },
}
/** Restzeit des Trainings als m:ss */
const fmtClock = (sec: number) => {
  const t = Math.max(0, Math.ceil(sec))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
const handLabel = (h: string) => (h === 'left' ? 'Links' : h === 'right' ? 'Rechts' : 'Beide Hände')
const kgLabel = (kg?: number) => (kg ? `${kg > 0 ? '+' : ''}${kg} kg` : 'Körpergewicht')
/** Last-Anzeige für einen Zug: Hangboard = Zusatzgewicht, Crimpblock = Gewicht am Block der jeweiligen Hand. */
const loadLabel = (b: FingerBlock, hand: string) => {
  if (b.mode !== 'lift') return kgLabel(b.addedKg)
  const kg = loadFor(b, hand)
  return kg ? `${kg} kg am Block` : 'Gewicht ?'
}

export function HangTimer({ id }: { id: string }) {
  const { get, config } = useStore()
  const stored = get(id)
  const [draft] = useState<Session | undefined>(() => {
    if (stored) return undefined
    try {
      const d = JSON.parse(localStorage.getItem(HANG_DRAFT) ?? 'null') as Session | null
      return d?.id === id ? d : undefined
    } catch {
      return undefined
    }
  })
  const session = stored ?? draft
  const route = `hangtimer/${id}`
  // Laufendes Training (z.B. nach Wechsel in den Kalender) wieder aufnehmen
  const [saved] = useState(() => readTimer('hang', route))
  const [blocks, setBlocks] = useState<FingerBlock[]>(() =>
    (saved?.data?.blocks as FingerBlock[] | undefined) ??
    (session?.status === 'done' ? session.finger?.blocks.map((b) => ({ ...b })) ?? [] : resolveBlocks(session?.finger?.blocks ?? [], config.finger)),
  )
  const [phase, setPhase] = useState<'setup' | 'run' | 'done'>(saved?.phase ?? 'setup')
  const [startedAt, setStartedAt] = useState(saved?.startedAt ?? 0)
  const [endedAt, setEndedAt] = useState((saved?.data?.endedAt as number) ?? 0)
  const [doneReps, setDoneReps] = useState((saved?.data?.doneReps as number) ?? 0)
  const [notes, setNotes] = useState('')
  const [init, setInit] = useState<RunState | undefined>(() => saved ?? undefined)
  const crimpTool = session?.finger?.tool === 'crimpblock' || blocks.some((b) => b.mode === 'lift')
  const base = (): Omit<LiveTimer, 'phase' | 'idx' | 'endAt' | 'pausedLeft'> => ({
    route,
    title: session?.title ?? 'Hangboard',
    icon: crimpTool ? '🧱' : '✋',
    startedAt,
    draftId: draft?.id,
    data: { blocks, doneReps },
  })

  if (!session) return <div className="page"><p className="muted">Training nicht gefunden.</p></div>
  const crimp = session.finger?.tool === 'crimpblock' || blocks.some((b) => b.mode === 'lift')
  if (phase === 'setup')
    return (
      <Setup
        title={session.title}
        crimp={crimp}
        blocks={blocks}
        setBlocks={setBlocks}
        onStart={() => {
          setStartedAt(Date.now())
          setPhase('run')
        }}
      />
    )
  if (phase === 'run')
    return (
      <Runner
        title={session.title}
        crimp={crimp}
        blocks={blocks}
        init={init}
        initDone={doneReps}
        onState={(st, sub) => writeTimer('hang', { ...base(), startedAt: startedAt || Date.now(), phase: 'run', ...st, sub })}
        onEnd={(reps, st) => {
          const end = Date.now()
          setDoneReps(reps)
          setInit(st)
          setEndedAt(end)
          setPhase('done')
          writeTimer('hang', { ...base(), phase: 'done', ...st, sub: `${reps} ${crimp ? 'Züge' : 'Hangs'}`, data: { blocks, doneReps: reps, endedAt: end } })
        }}
      />
    )
  return <Finish crimp={crimp} session={session} stored={stored} blocks={blocks} startedAt={startedAt} endedAt={endedAt} doneReps={doneReps} isDraft={!!draft} notes={notes} setNotes={setNotes} onResume={() => setPhase('run')} />
}

function Setup({ title, blocks, setBlocks, onStart, crimp }: { title: string; blocks: FingerBlock[]; setBlocks: (b: FingerBlock[]) => void; onStart: () => void; crimp: boolean }) {
  const total = buildSteps(blocks).reduce((a, s) => a + s.sec, 0)
  const setField = (i: number, k: 'addedKg' | 'kgL' | 'kgR', kg: number) =>
    setBlocks(blocks.map((b, j) => (j === i ? { ...b, [k]: Math.max(k === 'addedKg' ? -100 : 0, Math.round(kg * 2) / 2) || undefined } : b)))
  const stepper = (i: number, k: 'addedKg' | 'kgL' | 'kgR', label: string, v?: number) => (
    <div className="trk-att" key={k}>
      <button onClick={() => setField(i, k, (v ?? 0) - 2.5)}>−</button>
      <div>
        <input className="kg-in" type="number" inputMode="decimal" step="0.5" value={v ?? ''} placeholder="0" onChange={(e) => setField(i, k, Number(e.target.value))} />
        <span>{label}</span>
      </div>
      <button onClick={() => setField(i, k, (v ?? 0) + 2.5)}>+</button>
    </div>
  )
  const usesHand = (b: FingerBlock, h: 'left' | 'right') => b.hand === h || ['each', 'eachSet', 'alternate'].includes(b.hand)
  return (
    <div className="page tracker">
      <h2>{crimp ? '🧱' : '✋'} {title}</h2>
      <p className="muted">
        Dauer {fmtDuration(Math.round(total / 60))} inkl. Pausen.{' '}
        {crimp ? 'Gewicht am Block pro Hand einstellen. Der Timer zeigt gross, welche Hand dran ist.' : 'Zusatzgewicht pro Block einstellen (negativ = Entlastung mit Flaschenzug).'}
      </p>
      {blocks.map((b, i) => (
        <div key={i} className="card hang-block">
          <b>{b.name}</b>
          <span className="sub">
            {b.sets}×{b.reps} · {b.hangSec}s {b.mode === 'hang' ? 'hängen' : 'ziehen'} / {b.restSec}s Pause{b.sets > 1 ? ` · ${b.setRestSec || b.restSec}s Satzpause` : ''} · {b.grip}
            {b.edgeMm ? ` ${b.edgeMm} mm` : ''}
            {b.hand !== 'both' ? ` · ${({ alternate: 'einarmig abwechselnd', each: 'L + R je Wdh.', eachSet: 'Satz L, dann R' } as Record<string, string>)[b.hand] ?? handLabel(b.hand)}` : ''}
          </span>
          {b.mode === 'lift' ? (
            <div className="hand-kg">
              {usesHand(b, 'left') && stepper(i, 'kgL', 'kg links', b.kgL)}
              {usesHand(b, 'right') && stepper(i, 'kgR', 'kg rechts', b.kgR)}
            </div>
          ) : (
            stepper(i, 'addedKg', 'Zusatz kg', b.addedKg)
          )}
        </div>
      ))}
      <button className="trk-save" onClick={onStart} disabled={!blocks.length}>
        ▶ Start
      </button>
    </div>
  )
}

type RunState = Pick<LiveTimer, 'idx' | 'endAt' | 'pausedLeft'>

function Runner({
  title,
  blocks,
  onEnd,
  crimp,
  init,
  initDone,
  onState,
}: {
  title: string
  blocks: FingerBlock[]
  onEnd: (doneReps: number, st: RunState) => void
  crimp: boolean
  init?: RunState
  initDone: number // nach «Fortsetzen»: schon Gemachtes zählt weiter
  onState: (st: RunState, sub: string) => void
}) {
  const steps = useMemo(() => buildSteps(blocks), [blocks])
  const [first] = useState<RunState>(() => (init ? resumeState(init, (i) => steps[i]?.sec) : { idx: 0, endAt: Date.now() + (steps[0]?.sec ?? 0) * 1000, pausedLeft: null }))
  const [idx, setIdx] = useState(first.idx)
  const [endAt, setEndAt] = useState(first.endAt)
  const [pausedLeft, setPausedLeft] = useState<number | null>(first.pausedLeft)
  const [now, setNow] = useState(() => Date.now())
  const lastBeep = useRef(-1)
  const land = useLandscape()
  useWakeLock(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [])

  const step = steps[idx]
  const left = pausedLeft ?? Math.max(0, (endAt - now) / 1000)
  const secLeft = Math.ceil(left)
  const passedReps = steps.slice(0, idx).filter((s) => s.kind === 'work').length
  const doneReps = Math.max(initDone, passedReps)
  const totalReps = steps.filter((s) => s.kind === 'work').length
  // Stand sichern, damit das Training unter "Aufzeichnen" fortgesetzt werden kann
  const report = useRef(onState)
  report.current = onState
  useEffect(() => {
    report.current({ idx, endAt, pausedLeft }, `${doneReps}/${totalReps} ${crimp ? 'Züge' : 'Hangs'}`)
  }, [idx, endAt, pausedLeft, doneReps, totalReps, crimp])

  const goTo = (i: number) => {
    if (i >= steps.length) {
      // «Fortsetzen» nach dem Ende beginnt angehalten vor dem letzten Zug
      const w = steps.findLastIndex((s) => s.kind === 'work')
      const last = w > 0 && steps[w - 1].kind !== 'work' ? w - 1 : w
      return onEnd(totalReps, { idx: last, endAt: Date.now(), pausedLeft: Math.min(steps[last].sec, 10) })
    }
    setIdx(i)
    setEndAt(Date.now() + steps[i].sec * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
  }

  // Zurückspringen: letzte Wiederholung oder ganze Übung nochmals
  const jumpTo = (i: number, maxSec?: number) => {
    setIdx(i)
    setEndAt(Date.now() + Math.min(steps[i].sec, maxSec ?? Infinity) * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
  }
  const lastWork = () => {
    for (let i = Math.min(idx, steps.length - 1); i >= 0; i--) if (steps[i].kind === 'work') return i
    return -1
  }
  const redoRep = () => {
    const w = lastWork()
    if (w < 0) return
    if (w > 0 && steps[w - 1].kind !== 'work') jumpTo(w - 1, 10)
    else jumpTo(w)
  }
  const redoBlock = () => {
    const w = lastWork()
    if (w < 0) return
    const bi = (steps[w] as Extract<(typeof steps)[number], { kind: 'work' }>).block
    const first = steps.findIndex((x) => x.kind === 'work' && x.block === bi)
    if (first > 0 && steps[first - 1].kind === 'prep') jumpTo(first - 1)
    else if (first > 0 && steps[first - 1].kind === 'rest') jumpTo(first - 1, 10)
    else jumpTo(first)
  }

  // "Weiter" in einer Pause: nicht sofort ziehen, sondern noch 5 s zum Greifen
  const skip = () => {
    if (step && step.kind !== 'work' && steps[idx + 1]?.kind === 'work' && left > SKIP_LEAD_SEC + 0.5) {
      if (pausedLeft !== null) setPausedLeft(SKIP_LEAD_SEC)
      else setEndAt(Date.now() + SKIP_LEAD_SEC * 1000)
      lastBeep.current = -1
      return
    }
    goTo(idx + 1)
  }

  // Phasenwechsel und Countdown-Töne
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
  const kind = step.kind === 'rest' && step.label === SWITCH ? 'switch' : step.kind === 'rest' && step.label !== 'Pause' ? 'long' : step.kind
  const ph = PHASE[kind]
  const block = step.kind === 'work' ? blocks[step.block] : undefined
  const nextWork = steps.slice(idx + 1).find((s) => s.kind === 'work')
  const nextBlock = nextWork && nextWork.kind === 'work' ? blocks[nextWork.block] : undefined
  const progress = step.sec ? 1 - left / step.sec : 1
  const sk = land ? 190 : 120
  // Querformat: Farbstreifen am Bildschirmrand der Hand, die (als Nächstes) zieht
  const edgeHand = step.kind === 'work' ? step.hand : nextWork?.kind === 'work' ? nextWork.hand : 'both'
  // Aktueller (bzw. in Pausen der nächste) Zug für die Fortschrittsanzeige
  const cw = step.kind === 'work' ? step : nextWork?.kind === 'work' ? nextWork : undefined
  const curBlock = cw ? cw.block : blocks.length

  return (
    <div className="hang-run" style={{ background: ph.bg }}>
      {edgeHand !== 'both' && <div className={`hang-edge ${edgeHand} ${step.kind === 'work' ? '' : 'next'}`} />}
      <div className="hang-top">
        <span>{title}</span>
        <span>
          noch {fmtClock(left + steps.slice(idx + 1).reduce((a, s) => a + s.sec, 0))} · {doneReps}/{totalReps} {crimp ? 'Züge' : 'Hangs'}
        </span>
      </div>
      {blocks.length > 1 && (
        <WorkoutProgress
          dark
          items={blocks.map((b, i) => ({ label: b.name, total: b.sets, done: i < curBlock ? b.sets : i === curBlock && cw ? cw.set : 0 }))}
          current={curBlock}
        />
      )}
      <div className="hang-main">
      <div className="hang-phase">{step.kind === 'rest' && kind === 'long' && step.label.startsWith('Pause vor') ? 'Blockpause' : step.kind === 'work' && crimp ? 'Ziehen' : ph.label}</div>
      {step.kind === 'work' && step.hand !== 'both' && <div className={`hang-hand ${step.hand}`}>{step.hand === 'left' ? '◀ LINKE HAND' : 'RECHTE HAND ▶'}</div>}
      {step.kind !== 'work' && nextWork?.kind === 'work' && nextWork.hand !== 'both' && (
        <div className={`hang-hand next ${nextWork.hand}`}>als Nächstes: {nextWork.hand === 'left' ? '◀ LINKE HAND' : 'RECHTE HAND ▶'}</div>
      )}
      <div className={`hang-sec ${step.kind === 'rest' && steps[idx + 1]?.kind === 'work' && left <= SOON_SEC ? 'soon' : ''}`}>{secLeft}</div>
      <div className="hang-bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      </div>
      <div className="hang-side">
      {block && step.kind === 'work' && (
        <div className="hang-info">
          <span className="hang-tag">Jetzt</span>
          <b>{block.name}</b>
          <span>
            Satz {step.set + 1}/{block.sets} · Wdh. {step.rep + 1}/{block.reps} · {handLabel(step.hand)}
          </span>
          <span className="hang-kg">{loadLabel(block, step.hand)}</span>
          <span className="ft-detail">{blockSummary(block)}</span>
          {block.notes && <span className="ft-detail">{block.notes}</span>}
          <GripSketch device={block.device} hold={block.hold} grip={block.grip} height={sk} />
        </div>
      )}
      {step.kind !== 'work' && nextBlock && nextWork?.kind === 'work' && (
        <div className="hang-info">
          <span className="hang-tag">Als Nächstes</span>
          <b>{nextBlock.name}</b>
          <span>
            Satz {nextWork.set + 1}/{nextBlock.sets} · Wdh. {nextWork.rep + 1}/{nextBlock.reps} · {handLabel(nextWork.hand)} · {nextBlock.grip}
            {nextBlock.edgeMm ? ` ${nextBlock.edgeMm} mm` : ''}
          </span>
          <span className="hang-kg">{loadLabel(nextBlock, nextWork.hand)}</span>
          <span className="ft-detail">{blockSummary(nextBlock)}</span>
          {nextBlock.notes && <span className="ft-detail">{nextBlock.notes}</span>}
          <GripSketch device={nextBlock.device} hold={nextBlock.hold} grip={nextBlock.grip} height={sk} />
        </div>
      )}
      </div>
      <TimerControls
        paused={pausedLeft !== null}
        onPause={() => setPausedLeft(left)}
        onResume={() => (unlockSound(), setEndAt(Date.now() + (pausedLeft ?? 0) * 1000), setPausedLeft(null))}
        onSkip={skip}
        more={[
          { label: '↺ Wdh.', onClick: redoRep, disabled: lastWork() < 0 },
          { label: '⏮ Übung', onClick: redoBlock, disabled: lastWork() < 0 },
          { label: 'Beenden', onClick: () => onEnd(Math.max(doneReps, passedReps + (step.kind === 'work' && progress > 0.8 ? 1 : 0)), { idx, endAt, pausedLeft: left }) },
        ]}
      />
    </div>
  )
}

function Finish({
  crimp,
  session,
  stored,
  blocks,
  startedAt,
  endedAt,
  doneReps,
  isDraft,
  notes,
  setNotes,
  onResume,
}: {
  crimp: boolean
  session: Session
  stored?: Session
  blocks: FingerBlock[]
  startedAt: number
  endedAt: number
  doneReps: number
  isDraft: boolean
  notes: string
  setNotes: (s: string) => void
  onResume: () => void
}) {
  const { save } = useStore()
  const total = buildSteps(blocks).filter((s) => s.kind === 'work').length
  const [quality, setQuality] = useState<number>()
  const [rpe, setRpe] = useState<number>()
  const [share, setShare] = useState(false)
  const [pain, setPain] = useState<Pain>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000))

  const submit = async () => {
    setBusy(true)
    setErr('')
    const next: Session = {
      ...session,
      status: 'done',
      ...(isDraft ? {} : { date: startedAt ? toISO(new Date(startedAt)) : session.date }),
      time: session.time ?? clockOf(startedAt),
      durationMin: min,
      ...ratingOf(quality, rpe),
      ...painOrNone(pain),
      finger: { ...session.finger, blocks, progress: { done: doneReps, total } },
    }
    if (notes.trim()) next.comment = notes.trim()
    if (notes.trim() && share) next.stravaNote = true
    try {
      await save(next, stored)
      if (isDraft) localStorage.removeItem(HANG_DRAFT)
      writeTimer('hang', null)
      go(`s/${encodeURIComponent(next.id)}`)
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }

  return (
    <div className="page tracker">
      <div className="trk-head">
        <b>Training beendet</b>
        <span className="trk-clock">{fmtDuration(min)}</span>
      </div>
      <div className="trk-kpis">
        <div>
          <b>
            {doneReps}/{total}
          </b>
          <span>{crimp ? 'Züge' : 'Hangs'}</span>
        </div>
        <div>
          <b>{doneReps < total ? 'früher' : 'komplett'}</b>
          <span>beendet</span>
        </div>
        <div>
          <b>{blocks.length}</b>
          <span>Blöcke</span>
        </div>
      </div>
      <Rating quality={quality} setQuality={setQuality} rpe={rpe} setRpe={setRpe} />
      <PainInput areas={['finger', 'elbow']} value={pain} onChange={setPain} />
      <NoteField value={notes} onChange={setNotes} placeholder="Haut, Finger, Gefühl …" share={share} onShare={setShare} />
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Training speichern'}
      </button>
      <button className="btn" disabled={busy} onClick={onResume}>
        ▶ Training fortsetzen
      </button>
      <button className="btn" onClick={() => (isDraft && localStorage.removeItem(HANG_DRAFT), writeTimer('hang', null), go(crimp ? 'crimpblock' : 'hangboard'))}>
        Verwerfen
      </button>
    </div>
  )
}
