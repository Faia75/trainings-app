import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtDuration } from '../lib/dates'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { FingerBlock, Session } from '../lib/types'
import { HANG_DRAFT, buildSteps } from './FingerTrainer'

// Hangboard-Timer ohne Messgerät: Zusatzgewicht je Block, Vollbild in Phasenfarbe, früh beenden, Ausführung bewerten.

const PHASE = {
  prep: { label: 'Bereit machen', bg: '#b45309' },
  work: { label: 'Hängen', bg: '#15803d' },
  rest: { label: 'Pause', bg: '#1d4ed8' },
  long: { label: 'Satzpause', bg: '#6d28d9' },
}
const QUALITY = ['Abgebrochen / sehr unsauber', 'Unsauber', 'Okay', 'Sauber', 'Perfekt']
const handLabel = (h: string) => (h === 'left' ? 'Links' : h === 'right' ? 'Rechts' : 'Beide Hände')
const kgLabel = (kg?: number) => (kg ? `${kg > 0 ? '+' : ''}${kg} kg` : 'Körpergewicht')

export function HangTimer({ id }: { id: string }) {
  const { get } = useStore()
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
  const [blocks, setBlocks] = useState<FingerBlock[]>(() => session?.finger?.blocks.map((b) => ({ ...b })) ?? [])
  const [phase, setPhase] = useState<'setup' | 'run' | 'done'>('setup')
  const [startedAt, setStartedAt] = useState(0)
  const [endedAt, setEndedAt] = useState(0)
  const [doneReps, setDoneReps] = useState(0)

  if (!session) return <div className="page"><p className="muted">Training nicht gefunden.</p></div>
  if (phase === 'setup')
    return (
      <Setup
        title={session.title}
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
        blocks={blocks}
        onEnd={(reps) => {
          setDoneReps(reps)
          setEndedAt(Date.now())
          setPhase('done')
        }}
      />
    )
  return <Finish session={session} stored={stored} blocks={blocks} startedAt={startedAt} endedAt={endedAt} doneReps={doneReps} isDraft={!!draft} />
}

function Setup({ title, blocks, setBlocks, onStart }: { title: string; blocks: FingerBlock[]; setBlocks: (b: FingerBlock[]) => void; onStart: () => void }) {
  const total = buildSteps(blocks).reduce((a, s) => a + s.sec, 0)
  const setKg = (i: number, kg: number) => setBlocks(blocks.map((b, j) => (j === i ? { ...b, addedKg: Math.round(kg * 2) / 2 || undefined } : b)))
  return (
    <div className="page tracker">
      <h2>✋ {title}</h2>
      <p className="muted">Dauer {fmtDuration(Math.round(total / 60))} inkl. Pausen. Zusatzgewicht pro Block einstellen (negativ = Entlastung mit Flaschenzug).</p>
      {blocks.map((b, i) => (
        <div key={i} className="card hang-block">
          <b>{b.name}</b>
          <span className="sub">
            {b.sets}×{b.reps} · {b.hangSec}s hängen / {b.restSec}s Pause{b.sets > 1 ? ` · ${b.setRestSec || b.restSec}s Satzpause` : ''} · {b.grip}
            {b.edgeMm ? ` ${b.edgeMm} mm` : ''}
            {b.hand !== 'both' ? ` · ${b.hand === 'alternate' ? 'einarmig abwechselnd' : handLabel(b.hand)}` : ''}
          </span>
          <div className="trk-att">
            <button onClick={() => setKg(i, (b.addedKg ?? 0) - 2.5)}>−</button>
            <div>
              <input
                className="kg-in"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={b.addedKg ?? ''}
                placeholder="0"
                onChange={(e) => setKg(i, Number(e.target.value))}
              />
              <span>Zusatz kg</span>
            </div>
            <button onClick={() => setKg(i, (b.addedKg ?? 0) + 2.5)}>+</button>
          </div>
        </div>
      ))}
      <button className="trk-save" onClick={onStart} disabled={!blocks.length}>
        ▶ Start
      </button>
    </div>
  )
}

function Runner({ title, blocks, onEnd }: { title: string; blocks: FingerBlock[]; onEnd: (doneReps: number) => void }) {
  const steps = useMemo(() => buildSteps(blocks), [blocks])
  const [idx, setIdx] = useState(0)
  const [endAt, setEndAt] = useState(() => Date.now() + (steps[0]?.sec ?? 0) * 1000)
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
  const doneReps = steps.slice(0, idx).filter((s) => s.kind === 'work').length
  const totalReps = steps.filter((s) => s.kind === 'work').length

  const goTo = (i: number) => {
    if (i >= steps.length) return onEnd(totalReps)
    setIdx(i)
    setEndAt(Date.now() + steps[i].sec * 1000)
    setPausedLeft(null)
    lastBeep.current = -1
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
  const kind = step.kind === 'rest' && step.label !== 'Pause' ? 'long' : step.kind
  const ph = PHASE[kind]
  const block = step.kind === 'work' ? blocks[step.block] : undefined
  const nextWork = steps.slice(idx + 1).find((s) => s.kind === 'work')
  const nextBlock = nextWork && nextWork.kind === 'work' ? blocks[nextWork.block] : undefined
  const progress = step.sec ? 1 - left / step.sec : 1

  return (
    <div className="hang-run" style={{ background: ph.bg }}>
      <div className="hang-top">
        <span>{title}</span>
        <span>
          {doneReps}/{totalReps} Hangs
        </span>
      </div>
      <div className="hang-phase">{step.kind === 'rest' && kind === 'long' && step.label.startsWith('Pause vor') ? 'Blockpause' : ph.label}</div>
      <div className="hang-sec">{secLeft}</div>
      <div className="hang-bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      {block && step.kind === 'work' && (
        <div className="hang-info">
          <b>{block.name}</b>
          <span>
            Satz {step.set + 1}/{block.sets} · Wdh. {step.rep + 1}/{block.reps} · {handLabel(step.hand)}
          </span>
          <span className="hang-kg">{kgLabel(block.addedKg)}</span>
        </div>
      )}
      {step.kind !== 'work' && nextBlock && nextWork?.kind === 'work' && (
        <div className="hang-info">
          <span>Als Nächstes</span>
          <b>{nextBlock.name}</b>
          <span>
            {handLabel(nextWork.hand)} · {nextBlock.grip}
            {nextBlock.edgeMm ? ` ${nextBlock.edgeMm} mm` : ''}
          </span>
          <span className="hang-kg">{kgLabel(nextBlock.addedKg)}</span>
        </div>
      )}
      <div className="hang-ctrl">
        <button onClick={() => (pausedLeft === null ? setPausedLeft(left) : (setEndAt(Date.now() + pausedLeft * 1000), setPausedLeft(null)))}>
          {pausedLeft === null ? '⏸ Pause' : '▶ Weiter'}
        </button>
        <button onClick={() => goTo(idx + 1)}>⏭ Weiter</button>
        <button className="stop" onClick={() => onEnd(doneReps + (step.kind === 'work' && progress > 0.8 ? 1 : 0))}>
          ■ Beenden
        </button>
      </div>
    </div>
  )
}

function Finish({
  session,
  stored,
  blocks,
  startedAt,
  endedAt,
  doneReps,
  isDraft,
}: {
  session: Session
  stored?: Session
  blocks: FingerBlock[]
  startedAt: number
  endedAt: number
  doneReps: number
  isDraft: boolean
}) {
  const { save } = useStore()
  const total = buildSteps(blocks).filter((s) => s.kind === 'work').length
  const [quality, setQuality] = useState(4)
  const [rpe, setRpe] = useState(8)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000))

  const submit = async () => {
    setBusy(true)
    setErr('')
    const next: Session = {
      ...session,
      status: 'done',
      durationMin: min,
      rpe,
      quality,
      finger: { ...session.finger, blocks, progress: { done: doneReps, total } },
    }
    if (notes) next.notes = [session.notes, notes].filter(Boolean).join('\n')
    try {
      await save(next, stored)
      if (isDraft) localStorage.removeItem(HANG_DRAFT)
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
          <span>Hangs</span>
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
      <div className="trk-label">Wie sauber war die Ausführung?</div>
      <div className="quality">
        {QUALITY.map((q, i) => (
          <button key={q} className={quality === i + 1 ? 'on' : ''} onClick={() => setQuality(i + 1)}>
            <b>{'★'.repeat(i + 1)}</b>
            <span>{q}</span>
          </button>
        ))}
      </div>
      <div className="trk-label">Wie hart war's? (RPE)</div>
      <div className="trk-rpe">
        {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button key={n} className={rpe === n ? 'on' : ''} onClick={() => setRpe(n)}>
            {n}
          </button>
        ))}
      </div>
      <label>
        Notiz (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Haut, Finger, Gefühl …" />
      </label>
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Training speichern'}
      </button>
      <button className="btn" onClick={() => (isDraft && localStorage.removeItem(HANG_DRAFT), go('hangboard'))}>
        Verwerfen
      </button>
    </div>
  )
}
