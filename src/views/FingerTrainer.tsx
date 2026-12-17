import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fmtSec } from '../lib/dates'
import { beep, bluetoothAvailable, useProgressor, useWakeLock, type Sample } from '../lib/progressor'
import { go } from '../lib/router'
import { applyTests, evaluateTests, refLabel, resolveBlocks } from '../lib/fingerProfile'
import { useStore } from '../lib/store'
import type { FingerBlock, FingerResult, Session } from '../lib/types'

// Geführtes Fingerkraft-Training mit Live-Kraftmessung (oder nur Timer ohne Gerät).

type Step =
  | { kind: 'prep'; sec: number; label: string }
  | { kind: 'work'; sec: number; block: number; set: number; rep: number; hand: 'left' | 'right' | 'both' }
  | { kind: 'rest'; sec: number; label: string }

export const HANG_DRAFT = 'ta-hang-draft'
export const SWITCH = 'Hand wechseln'

/** Last für eine Hand: Crimpblock-Gewicht bzw. Tindeq-Ziel (pro Hand), sonst Zusatzgewicht. */
export const loadFor = (b: FingerBlock, hand: string) =>
  hand === 'left' ? (b.kgL ?? b.targetKg) : hand === 'right' ? (b.kgR ?? b.targetKg) : (b.targetKg ?? b.kgL)
const PREP_SEC = 5
const BLOCK_REST_SEC = 120

export function buildSteps(blocks: FingerBlock[]): Step[] {
  const steps: Step[] = []
  blocks.forEach((b, bi) => {
    if (bi > 0) steps.push({ kind: 'rest', sec: b.blockRestSec ?? BLOCK_REST_SEC, label: `Pause vor: ${b.name}` })
    steps.push({ kind: 'prep', sec: PREP_SEC, label: b.name })
    const sw = b.switchSec ?? 5
    const swap = () => sw > 0 && steps.push({ kind: 'rest', sec: sw, label: SWITCH })
    for (let set = 0; set < b.sets; set++) {
      if (b.hand === 'eachSet') {
        // Satz komplett links, Handwechsel, Satz komplett rechts
        for (const hand of ['left', 'right'] as const) {
          for (let rep = 0; rep < b.reps; rep++) {
            steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand })
            if (rep < b.reps - 1 && b.restSec > 0) steps.push({ kind: 'rest', sec: b.restSec, label: 'Pause' })
          }
          if (hand === 'left') swap()
        }
        if (set < b.sets - 1) steps.push({ kind: 'rest', sec: b.setRestSec || b.restSec, label: 'Satzpause' })
        continue
      }
      for (let rep = 0; rep < b.reps; rep++) {
        if (b.hand === 'each') {
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand: 'left' })
          swap()
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand: 'right' })
        } else {
          const hand = b.hand === 'alternate' ? (rep % 2 === 0 ? 'left' : 'right') : b.hand === 'both' ? 'both' : b.hand
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand })
        }
        const lastRep = rep === b.reps - 1
        const lastSet = set === b.sets - 1
        if (lastRep && lastSet) continue
        const rest = lastRep ? b.setRestSec || b.restSec : b.restSec
        if (rest > 0) steps.push({ kind: 'rest', sec: rest, label: lastRep ? 'Satzpause' : 'Pause' })
      }
    }
  })
  return steps
}

const handLabel = (h: string) => (h === 'left' ? 'Links' : h === 'right' ? 'Rechts' : 'Beide Hände')

export function FingerTrainer({ id }: { id?: string }) {
  const { get, save, config, saveConfig } = useStore()
  const stored = id ? get(id) : undefined
  // Hangboard-Routine direkt gestartet: Einheit existiert noch nicht, sie wird erst am Ende gespeichert
  const [draft] = useState<Session | undefined>(() => {
    if (stored || !id) return undefined
    try {
      const d = JSON.parse(localStorage.getItem(HANG_DRAFT) ?? 'null') as Session | null
      return d?.id === id ? d : undefined
    } catch {
      return undefined
    }
  })
  const session = stored ?? draft
  // Geplante Einheiten: Ziellasten in % von MVC/CF jetzt aus dem Profil ausrechnen
  const blocks = useMemo(
    () => (session?.status === 'done' ? session?.finger?.blocks ?? [] : resolveBlocks(session?.finger?.blocks ?? [], config.finger)),
    [session, config.finger],
  )
  const steps = useMemo(() => buildSteps(blocks), [blocks])
  const dev = useProgressor()

  const [running, setRunning] = useState(false)
  const [stepIdx, setStepIdx] = useState(-1) // -1 = noch nicht gestartet
  const [remaining, setRemaining] = useState(0)
  const [results, setResults] = useState<FingerResult[]>(session?.finger?.results ?? [])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [current, setCurrent] = useState(0)
  const [repPeak, setRepPeak] = useState(0)

  const stepEnd = useRef(0)
  const pausedLeft = useRef<number | null>(null)
  const workSamples = useRef<Sample[]>([])
  const history = useRef<Sample[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const lastBeep = useRef(-1)

  const step = stepIdx >= 0 ? steps[stepIdx] : undefined
  const finished = stepIdx >= steps.length && steps.length > 0
  useWakeLock(running)

  // Kraftwerte sammeln
  useEffect(
    () =>
      dev.subscribe((s) => {
        history.current.push(s)
        const cutoff = s.t - 10000
        while (history.current.length && history.current[0].t < cutoff) history.current.shift()
        if (step?.kind === 'work' && running) {
          workSamples.current.push(s)
          setRepPeak((p) => Math.max(p, s.kg))
        }
      }),
    [dev, step, running],
  )

  const finishWork = useCallback((st: Extract<Step, { kind: 'work' }>) => {
    const samples = workSamples.current
    workSamples.current = []
    if (!samples.length) return
    const peak = Math.max(...samples.map((s) => s.kg))
    const loaded = samples.filter((s) => s.kg > peak * 0.2)
    const avg = loaded.reduce((a, s) => a + s.kg, 0) / Math.max(1, loaded.length)
    // auf 10 Hz verdichten
    const t0 = samples[0].t
    const curve: number[] = []
    for (const s of samples) {
      const i = Math.floor((s.t - t0) / 100)
      curve[i] = Math.max(curve[i] ?? 0, s.kg)
    }
    const r: FingerResult = {
      block: st.block,
      set: st.set,
      rep: st.rep,
      hand: st.hand,
      peakKg: round1(peak),
      avgKg: round1(avg),
      durationSec: round1((samples[samples.length - 1].t - t0) / 1000),
      curve: Array.from(curve, (v) => round1(v ?? 0)),
    }
    setResults((prev) => [...prev.filter((x) => !(x.block === r.block && x.set === r.set && x.rep === r.rep && x.hand === r.hand)), r])
  }, [])

  const enter = useCallback(
    (i: number) => {
      const prev = stepIdx >= 0 ? steps[stepIdx] : undefined
      if (prev?.kind === 'work') finishWork(prev)
      setStepIdx(i)
      setRepPeak(0)
      workSamples.current = []
      lastBeep.current = -1
      const st = steps[i]
      if (!st) {
        setRunning(false)
        beep(660, 400)
        return
      }
      stepEnd.current = performance.now() + st.sec * 1000
      setRemaining(st.sec)
      if (st.kind === 'work') beep(1200, 250)
      else if (prev?.kind === 'work') beep(500, 250)
    },
    [stepIdx, steps, finishWork],
  )

  // Timer-Schleife + Live-Chart
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const now = performance.now()
      if (running && step) {
        const left = (stepEnd.current - now) / 1000
        setRemaining(Math.max(0, left))
        const whole = Math.ceil(left)
        if (step.kind !== 'work' && whole <= 3 && whole > 0 && whole !== lastBeep.current) {
          lastBeep.current = whole
          beep(880, 100)
        }
        if (left <= 0) enter(stepIdx + 1)
      }
      setCurrent(dev.last.current.kg)
      draw(canvas.current, history.current, step?.kind === 'work' && blocks[step.block] ? loadFor(blocks[step.block], step.hand) : undefined)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running, step, stepIdx, enter, dev.last, blocks])

  const start = () => {
    beep(880, 60) // Audio auf iOS per Nutzeraktion freischalten
    if (stepIdx < 0) {
      setRunning(true)
      enter(0)
    } else if (pausedLeft.current !== null) {
      stepEnd.current = performance.now() + pausedLeft.current * 1000
      pausedLeft.current = null
      setRunning(true)
    }
  }
  const pause = () => {
    pausedLeft.current = Math.max(0, (stepEnd.current - performance.now()) / 1000)
    setRunning(false)
  }
  const skip = () => {
    enter(stepIdx + 1)
    if (pausedLeft.current !== null) {
      pausedLeft.current = steps[stepIdx + 1]?.sec ?? 0
    }
  }

  const saveResults = async () => {
    if (!session) return
    setSaving(true)
    setErr(null)
    try {
      const next: Session = {
        ...session,
        status: 'done',
        finger: { blocks, results: [...results].sort((a, b) => a.block - b.block || a.set - b.set || a.rep - b.rep) },
      }
      if (!next.durationMin) next.durationMin = Math.round(steps.reduce((a, s) => a + s.sec, 0) / 60)
      await save(next, stored)
      if (draft) localStorage.removeItem(HANG_DRAFT)
      // Test-Blöcke (MVC/CF) automatisch ins Fingerkraft-Profil übernehmen
      const tests = evaluateTests(blocks, next.finger!.results ?? [], session.date, session.id)
      if (tests.length) {
        const edge = blocks.find((b) => b.test)?.edgeMm
        await saveConfig({ ...config, finger: applyTests(config.finger, tests, edge) })
      }
      await dev.disconnect()
      go(`s/${encodeURIComponent(session.id)}`)
    } catch (e) {
      setErr(String((e as Error).message ?? e))
      setSaving(false)
    }
  }

  const block = step?.kind === 'work' ? blocks[step.block] : undefined
  const nextWork = steps.slice(Math.max(0, stepIdx + 1)).find((s) => s.kind === 'work') as Extract<Step, { kind: 'work' }> | undefined
  const target = block && step?.kind === 'work' ? loadFor(block, step.hand) : undefined
  const pct = target ? Math.min(150, (current / target) * 100) : 0
  const workSteps = steps.filter((s) => s.kind === 'work').length
  const doneWork = steps.slice(0, Math.max(0, stepIdx)).filter((s) => s.kind === 'work').length

  return (
    <div className={`page trainer ${step?.kind ?? ''}`}>
      <div className="device-bar">
        {dev.status === 'connected' ? (
          <>
            <span className="dot on" /> Progressor verbunden {dev.battery && <span className="muted">· {dev.battery}</span>}
            <button className="btn small" onClick={dev.tare}>
              Tara
            </button>
            <button className="btn small" onClick={dev.disconnect}>
              Trennen
            </button>
          </>
        ) : (
          <>
            <span className="dot" /> {dev.status === 'connecting' ? 'Verbinde…' : 'Kein Gerät'}
            <button className="btn small primary" onClick={dev.connect} disabled={dev.status === 'connecting'}>
              Progressor verbinden
            </button>
          </>
        )}
      </div>
      {!bluetoothAvailable() && (
        <p className="hint">Bluetooth geht in Safari nicht. Für Live-Messung die App in Bluefy öffnen. Der Timer funktioniert trotzdem.</p>
      )}
      {dev.error && <p className="error">{dev.error}</p>}

      <div className="live">
        <div className="phase">
          {!step && !finished && (session ? session.title : 'Freie Messung')}
          {step?.kind === 'prep' && `Bereit machen · ${step.label}`}
          {step?.kind === 'rest' && step.label}
          {step?.kind === 'work' &&
            `${block?.name} · Satz ${step.set + 1}/${block?.sets} · Wdh. ${step.rep + 1}/${block?.reps}`}
          {finished && 'Fertig! 💪'}
        </div>
        {step?.kind === 'work' && <div className="hand">{handLabel(step.hand)}</div>}
        {step?.kind === 'work' && block?.test && (
          <div className="hint">{block.test === 'cf' ? 'CF-Test: jede Wiederholung voll ziehen' : 'Max-Test: voll ziehen'}</div>
        )}
        {step && <div className="timer">{fmtSec(Math.ceil(remaining))}</div>}
        <div className="force">
          <span className="kg">{current.toFixed(1)}</span> kg
          {step?.kind === 'work' && <span className="peak"> · Peak {repPeak.toFixed(1)}</span>}
        </div>
        {target ? (
          <div className="target-bar">
            <div style={{ width: `${Math.min(100, pct / 1.5)}%` }} className={pct >= 95 ? 'ok' : ''} />
            <span className="mark" style={{ left: `${100 / 1.5}%` }} />
            <span className="label">
              Ziel {target} kg{block?.pct ? ` · ${block.pct} % ${refLabel(block.pctOf)}` : ''}
            </span>
          </div>
        ) : null}
        <canvas ref={canvas} className="live-chart" width={600} height={180} />
        {(step?.kind === 'rest' || step?.kind === 'prep') && nextWork && (
          <p className="muted">
            Als nächstes: {blocks[nextWork.block].name}, {handLabel(nextWork.hand)}
            {loadFor(blocks[nextWork.block], nextWork.hand) ? `, Ziel ${loadFor(blocks[nextWork.block], nextWork.hand)} kg` : ''}
          </p>
        )}
        {steps.length > 0 && (
          <div className="progress">
            <div style={{ width: `${(doneWork / workSteps) * 100}%` }} />
          </div>
        )}
      </div>

      <div className="actions">
        {steps.length > 0 && !finished && (
          <>
            {running ? (
              <button className="btn big" onClick={pause}>
                ❚❚ Pause
              </button>
            ) : (
              <button className="btn big primary" onClick={start}>
                ▶ {stepIdx < 0 ? 'Start' : 'Weiter'}
              </button>
            )}
            {stepIdx >= 0 && (
              <button className="btn" onClick={skip}>
                Überspringen ⏭
              </button>
            )}
          </>
        )}
        {session && results.length > 0 && (finished || !running) && (
          <button className="btn primary" disabled={saving} onClick={saveResults}>
            {saving ? 'Speichere…' : `Ergebnisse speichern (${results.length})`}
          </button>
        )}
        {session && finished && results.length === 0 && (
          <button className="btn primary" disabled={saving} onClick={saveResults}>
            Als erledigt speichern
          </button>
        )}
      </div>
      {err && <p className="error">{err}</p>}

      {results.length > 0 && (
        <section>
          <h3>Diese Session</h3>
          <table className="results">
            <thead>
              <tr>
                <th>Block</th>
                <th>Satz/Wdh</th>
                <th>Hand</th>
                <th>Peak</th>
                <th>Ø</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>{blocks[r.block]?.name}</td>
                  <td>
                    {r.set + 1}/{r.rep + 1}
                  </td>
                  <td>{r.hand === 'left' ? 'L' : r.hand === 'right' ? 'R' : '–'}</td>
                  <td>{r.peakKg.toFixed(1)}</td>
                  <td>{r.avgKg.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

const round1 = (v: number) => Math.round(v * 10) / 10

function draw(c: HTMLCanvasElement | null, samples: Sample[], target?: number) {
  if (!c) return
  const g = c.getContext('2d')
  if (!g) return
  const { width: W, height: H } = c
  g.clearRect(0, 0, W, H)
  const now = performance.now()
  const max = Math.max(20, target ? target * 1.3 : 0, ...samples.map((s) => s.kg)) * 1.05
  const y = (kg: number) => H - (kg / max) * (H - 10)
  g.strokeStyle = 'rgba(255,255,255,0.08)'
  g.lineWidth = 1
  for (let kg = 10; kg < max; kg += 10) {
    g.beginPath()
    g.moveTo(0, y(kg))
    g.lineTo(W, y(kg))
    g.stroke()
  }
  if (target) {
    g.strokeStyle = '#22c55e'
    g.setLineDash([8, 6])
    g.beginPath()
    g.moveTo(0, y(target))
    g.lineTo(W, y(target))
    g.stroke()
    g.setLineDash([])
  }
  if (!samples.length) return
  g.strokeStyle = '#a855f7'
  g.lineWidth = 3
  g.beginPath()
  samples.forEach((s, i) => {
    const x = W - ((now - s.t) / 10000) * W
    if (i) g.lineTo(x, y(s.kg))
    else g.moveTo(x, y(s.kg))
  })
  g.stroke()
}
