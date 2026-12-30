import { NoteField } from '../components/NoteField'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { beep, bluetoothAvailable, useProgressor, useWakeLock, type Sample } from '../lib/progressor'
import { back, go } from '../lib/router'
import { readTimer, resumeState, writeTimer } from '../lib/live'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { applyTests, evaluateTests, refKey, refLabel, refVals, refValue, resolveBlocks } from '../lib/fingerProfile'
import { GripSketch } from '../components/GripSketch'
import { cleanCurve } from '../lib/forceCurve'
import { holdOf, loadedSec, repHit } from '../lib/hold'
import { blockSummary } from './SessionDetail'
import { SKIP_LEAD_SEC, SOON_SEC, SWITCH, buildSteps, loadFor, scaleBlock, type Step } from '../lib/fingerSteps'
import { holdOf as gripOf } from '../lib/devices'
import { useStore } from '../lib/store'
import { useLandscape } from '../lib/landscape'
import { clockOf, fmtDuration, toISO } from '../lib/dates'
import { PainInput, painOrNone } from '../components/PainInput'
import { Rating, ratingOf } from '../components/Rating'
import type { FingerBlock, FingerProfile, FingerResult, Pain, Session } from '../lib/types'

// Geführtes Fingerkraft-Training mit Live-Kraftmessung (oder nur Timer ohne Gerät).

export const HANG_DRAFT = 'ta-hang-draft'
export const WARMUP_ROUTINE = 'warmup-finger'
const warmKey = (back: string) => `ta-warm:${back}`

/** Vor dem Start: allgemeine Aufwärm-Routine (Puls, Schultern, Unterarme, Sehnengleiten), danach zurück in den Trainer. */
function WarmupCard({ routine, back }: { routine: string; back: string }) {
  const at = Number(sessionStorage.getItem(warmKey(back)) ?? 0)
  const warm = at > 0 && Date.now() - at < 30 * 60 * 1000
  return (
    <div className="card ft-warmup">
      {warm ? (
        <p>
          <b>✓ Allgemein aufgewärmt.</b> Jetzt folgt das stufenweise Aufwärmen am Gerät. Geht eine Stufe zäh oder zieht es im Finger: Stufe
          wiederholen oder heute leichter.
        </p>
      ) : (
        <>
          <p>
            <b>Zuerst allgemein aufwärmen (ca. 9 min).</b> Warme Sehnen und Ringbänder vertragen hohe Last deutlich besser. Danach geht es hier mit dem
            stufenweisen Aufwärmen am Gerät weiter.
          </p>
          <button className="btn primary" onClick={() => go(`routine/${routine}?then=${encodeURIComponent(back)}`)}>
            🔥 Aufwärm-Routine starten
          </button>
        </>
      )}
    </div>
  )
}
/** Merkt sich, dass die Aufwärm-Routine für dieses Training gemacht wurde. */
export const markWarm = (back: string) => sessionStorage.setItem(warmKey(back), String(Date.now()))
const handShort = (h: string) => (h === 'left' ? 'L' : h === 'right' ? 'R' : 'Max')
/** Welche Hände ein Block nutzt (für die Spalten "Max pro Satz"). */
const handsOf = (b: FingerBlock): ('left' | 'right' | 'both')[] =>
  b.hand === 'both' ? ['both'] : b.hand === 'left' ? ['left'] : b.hand === 'right' ? ['right'] : ['left', 'right']
const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const PHASE_NAME = { prep: 'Bereit machen', work: 'Ziehen', rest: 'Pause', long: 'Satzpause', block: 'Blockpause', switch: 'Hand wechseln' }
const phaseOf = (st?: Step) =>
  !st ? undefined : st.kind !== 'rest' ? st.kind : st.label === SWITCH ? 'switch' : st.label.startsWith('Pause vor') ? 'block' : st.label === 'Satzpause' ? 'long' : 'rest'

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
  // Laufendes Training wieder aufnehmen (nach Wechsel in eine andere Ansicht immer pausiert, Gerät neu verbinden)
  const route = id ? `train/${id}` : ''
  const [saved] = useState(() => (route ? readTimer('finger', route) : null))
  // Ziel im Training angepasst (in %, pro Block), z.B. -4 = 4 % leichter
  const [adj, setAdj] = useState<Record<number, number>>(() => (saved?.data?.adj as Record<number, number> | undefined) ?? {})
  // Geplante Einheiten: Ziellasten in % von MVC/CF jetzt aus dem Profil ausrechnen
  const blocks = useMemo(
    () =>
      (session?.status === 'done' ? session?.finger?.blocks ?? [] : resolveBlocks(session?.finger?.blocks ?? [], config.finger)).map((b, i) =>
        scaleBlock(b, adj[i] ?? 0),
      ),
    [session, config.finger, adj],
  )
  const steps = useMemo(() => buildSteps(blocks), [blocks])
  const dev = useProgressor()

  const [resumed] = useState(() => (saved ? resumeState(saved, (i) => steps[i]?.sec, true) : null))

  const [running, setRunning] = useState(false)
  const [stepIdx, setStepIdx] = useState(resumed?.idx ?? -1) // -1 = noch nicht gestartet
  const [remaining, setRemaining] = useState(resumed?.pausedLeft ?? 0)
  const [results, setResults] = useState<FingerResult[]>((saved?.data?.results as FingerResult[]) ?? session?.finger?.results ?? [])
  const [startedAt, setStartedAt] = useState(saved?.startedAt ?? 0)
  const [saving, setSaving] = useState(false)
  // Abschluss: Ende des Trainings (ms), sobald fertig oder beendet
  const [endedAt, setEndedAt] = useState((saved?.data?.endedAt as number | undefined) ?? 0)
  const [quality, setQuality] = useState<number>()
  const [rpe, setRpe] = useState<number>()
  const [share, setShare] = useState(false)
  const [pain, setPain] = useState<Pain>({})
  const [notes, setNotes] = useState('')
  const [sureCancel, setSureCancel] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [current, setCurrent] = useState(0)
  const [repPeak, setRepPeak] = useState(0)

  const stepEnd = useRef(0)
  const pausedLeft = useRef<number | null>(resumed?.pausedLeft ?? null)
  const workSamples = useRef<Sample[]>([])
  const history = useRef<Sample[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const lastBeep = useRef(-1)

  const land = useLandscape()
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
    const b = blocks[st.block]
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
      durationSec: loadedSec(Array.from(curve)),
      ...holdOf(Array.from(curve), b && loadFor(b, st.hand)),
      curve: cleanCurve(Array.from(curve)),
    }
    setResults((prev) => [...prev.filter((x) => !(x.block === r.block && x.set === r.set && x.rep === r.rep && x.hand === r.hand)), r])
  }, [blocks])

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

  // Ziel für die Grafik: im Zug das aktuelle, in Pausen schon das nächste
  const nextWork = steps.slice(Math.max(0, stepIdx + 1)).find((s) => s.kind === 'work') as Extract<Step, { kind: 'work' }> | undefined
  const cw = step?.kind === 'work' ? step : stepIdx < 0 ? (steps.find((s) => s.kind === 'work') as Extract<Step, { kind: 'work' }> | undefined) : nextWork
  const block = cw ? blocks[cw.block] : undefined
  const target = block && cw ? loadFor(block, cw.hand) : undefined

  // Gesamtuhr auch in Pausen weiterzählen lassen
  const [, tick] = useState(0)
  useEffect(() => {
    if (!startedAt) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [startedAt])
  const repPeakRef = useRef(0)
  repPeakRef.current = repPeak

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
      draw(canvas.current, history.current, target, step?.kind === 'work', step?.kind === 'work' ? repPeakRef.current : undefined)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running, step, stepIdx, enter, dev.last, target])
  // Stand sichern, damit das Training unter "Aufzeichnen" fortgesetzt oder abgebrochen werden kann
  // Nach «Fortsetzen» am Schluss zählt schon Gemachtes weiter
  const [doneMin, setDoneMin] = useState((saved?.data?.doneMin as number | undefined) ?? 0)
  const doneWork = Math.max(doneMin, steps.slice(0, Math.max(0, stepIdx)).filter((s) => s.kind === 'work').length)
  const workSteps = steps.filter((s) => s.kind === 'work').length
  useEffect(() => {
    if (!route || !session || stepIdx < 0) return
    const left = running ? Math.max(0, (stepEnd.current - performance.now()) / 1000) : pausedLeft.current ?? 0
    writeTimer('finger', {
      route,
      title: session.title,
      icon: '📈',
      sub: finished ? `${results.length} Züge gemessen` : `${doneWork}/${workSteps} Züge`,
      startedAt: startedAt || Date.now(),
      phase: finished ? 'done' : 'run',
      idx: stepIdx,
      endAt: Date.now() + left * 1000,
      pausedLeft: running ? null : left,
      draftId: draft?.id,
      data: { results, adj, endedAt, doneMin },
    })
  }, [route, session, stepIdx, running, results, finished, doneWork, workSteps, startedAt, draft, adj, endedAt, doneMin])
  // Fertig durchgelaufen: direkt zum Abschluss
  const canFinish = finished && !!session && session.status !== 'done'
  useEffect(() => {
    if (canFinish) setEndedAt((t) => t || Date.now())
  }, [canFinish])

  const start = () => {
    beep(880, 60) // Audio auf iOS per Nutzeraktion freischalten
    // Phase, Kraft, Kurve und Sätze auf einen Blick: zur Fortschrittsleiste scrollen
    document.querySelector('.ft .wo-prog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (stepIdx < 0) {
      setStartedAt(Date.now())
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
  // Zurückspringen: Wiederholung bzw. ganze Übung nochmals (Messwerte werden beim neuen Durchgang überschrieben)
  const jump = (i: number, maxSec?: number) => {
    enter(i)
    const sec = Math.min(steps[i]?.sec ?? 0, maxSec ?? Infinity)
    stepEnd.current = performance.now() + sec * 1000
    setRemaining(sec)
    if (pausedLeft.current !== null) pausedLeft.current = sec
  }
  const lastWorkIdx = () => {
    for (let i = Math.min(stepIdx, steps.length - 1); i >= 0; i--) if (steps[i].kind === 'work') return i
    return -1
  }
  const redoRep = () => {
    const w = lastWorkIdx()
    if (w < 0) return
    // kurze Vorbereitung (max. 10 s) vor der Wiederholung, falls davor eine Pause liegt
    if (w > 0 && steps[w - 1].kind !== 'work') jump(w - 1, 10)
    else jump(w)
  }
  // Nach dem Ende doch weitermachen. Schon ganz durch: angehalten vor dem letzten Zug
  const resumeTraining = () => {
    if (finished) {
      const w = lastWorkIdx()
      const i = w > 0 && steps[w - 1].kind !== 'work' ? w - 1 : w
      const sec = Math.min(steps[i].sec, 10)
      setDoneMin(doneWork)
      setStepIdx(i)
      setRemaining(sec)
      setRepPeak(0)
      pausedLeft.current = sec
    }
    setSureCancel(false)
    setEndedAt(0)
  }
  const redoBlock = () => {
    const w = lastWorkIdx()
    if (w < 0) return
    const bi = (steps[w] as Extract<Step, { kind: 'work' }>).block
    const first = steps.findIndex((x) => x.kind === 'work' && x.block === bi)
    setResults((prev) => prev.filter((r) => r.block !== bi))
    if (first > 0 && steps[first - 1].kind === 'prep') jump(first - 1)
    else if (first > 0 && steps[first - 1].kind === 'rest') jump(first - 1, 10)
    else jump(first)
  }
  const skip = () => {
    // In einer Pause nicht sofort ziehen: noch 5 s zum Greifen
    const left = pausedLeft.current ?? (stepEnd.current - performance.now()) / 1000
    if (step && step.kind !== 'work' && steps[stepIdx + 1]?.kind === 'work' && left > SKIP_LEAD_SEC + 0.5) {
      stepEnd.current = performance.now() + SKIP_LEAD_SEC * 1000
      setRemaining(SKIP_LEAD_SEC)
      if (pausedLeft.current !== null) pausedLeft.current = SKIP_LEAD_SEC
      lastBeep.current = -1
      return
    }
    enter(stepIdx + 1)
    if (pausedLeft.current !== null) {
      pausedLeft.current = steps[stepIdx + 1]?.sec ?? 0
    }
  }
  // Verbindung zum Tindeq weg: anhalten. Ein angefangener Zug wird nach dem Verbinden wiederholt.
  const lost = dev.status === 'lost'
  const onLost = useRef(() => {})
  useEffect(() => {
    onLost.current = () => {
      if (!running) return
      pause()
      if (step?.kind === 'work') redoRep()
    }
  })
  useEffect(() => {
    if (lost) onLost.current()
  }, [lost])
  const lostNote = lost && (
    <div className="ft-lost" role="alert">
      <span>
        <b>Keine Messwerte vom Progressor.</b> {stepIdx >= 0 && !finished ? 'Das Training ist angehalten.' : ''}
      </span>
      <button className="btn small primary" onClick={dev.connect}>
        Neu verbinden
      </button>
    </div>
  )
  const cancel = async () => {
    writeTimer('finger', null)
    if (draft) localStorage.removeItem(HANG_DRAFT)
    await dev.disconnect()
    if (session?.finger?.tool === 'crimpblock') go('crimpblock')
    else back('tracker')
  }

  const saveResults = async () => {
    if (!session) return
    setSaving(true)
    setErr(null)
    try {
      const from = startedAt || endedAt
      const next: Session = {
        ...session,
        status: 'done',
        date: from ? toISO(new Date(from)) : session.date,
        time: from ? clockOf(from) : session.time,
        // Echte Dauer statt der geplanten
        durationMin: Math.max(1, Math.round((endedAt - from) / 60000)),
        ...ratingOf(quality, rpe),
        ...painOrNone(pain),
        finger: {
          ...session.finger,
          blocks,
          results: [...results].sort((a, b) => a.block - b.block || a.set - b.set || a.rep - b.rep),
          progress: { done: doneWork, total: workSteps },
        },
      }
      if (notes.trim()) next.comment = notes.trim()
      if (notes.trim() && share) next.stravaNote = true
      await save(next, stored)
      if (draft) localStorage.removeItem(HANG_DRAFT)
      writeTimer('finger', null)
      // Test-Blöcke (MVC/CF) automatisch ins Fingerkraft-Profil übernehmen
      const tests = evaluateTests(blocks, next.finger!.results ?? [], next.date, session.id)
      if (tests.length) {
        const edge = blocks.find((b) => b.test && refKey(b) === 'default')?.edgeMm
        await saveConfig({ ...config, finger: applyTests(config.finger, tests, edge) })
      }
      await dev.disconnect()
      go(`s/${encodeURIComponent(session.id)}`)
    } catch (e) {
      setErr(String((e as Error).message ?? e))
      setSaving(false)
    }
  }

  const ph = phaseOf(step)
  const pct = target && step?.kind === 'work' ? (current / target) * 100 : 0
  const peakPct = target && repPeak ? (repPeak / target) * 100 : 0
  // Beim Ziehen: rot unter Ziel, grün im Ziel (±1 %, bis +2 % noch ok), darüber Pfeil nach unten
  const zone = target && step?.kind === 'work' ? (pct > 102 ? 'hi' : pct >= 99 ? 'ok' : 'lo') : ''
  const zoneText = zone === 'hi' ? '▼ weniger' : zone === 'ok' ? 'im Ziel' : zone === 'lo' ? 'zu wenig' : ''
  const soon = step?.kind === 'rest' && steps[stepIdx + 1]?.kind === 'work' && remaining <= SOON_SEC
  const curAdj = cw ? adj[cw.block] ?? 0 : 0
  const setCurAdj = (d: number) => cw && setAdj((a) => ({ ...a, [cw.block]: Math.max(-40, Math.min(20, (a[cw.block] ?? 0) + d)) }))
  const adjCtl =
    target && cw && session?.status !== 'done' ? (
      <span className="ft-adj">
        <button onClick={() => setCurAdj(-2)}>−2 %</button>
        <button onClick={() => setCurAdj(2)} disabled={curAdj >= 20}>
          +2 %
        </button>
      </span>
    ) : null
  const adjLabel = curAdj ? ` (${curAdj > 0 ? '+' : ''}${curAdj} %)` : ''
  const curBlock = cw ? cw.block : finished ? blocks.length : 0
  const leftSec = remaining + steps.slice(Math.max(0, stepIdx + 1)).reduce((a, s) => a + s.sec, 0)
  const elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0
  const pullSec = results.reduce((a, r) => a + r.durationSec, 0)
  // Max pro Satz und Hand (inkl. laufender Wiederholung)
  const setMax = (bi: number, set: number, hand: string) => {
    let m = 0
    for (const r of results) if (r.block === bi && r.set === set && (r.hand ?? 'both') === hand) m = Math.max(m, r.peakKg)
    if (step?.kind === 'work' && step.block === bi && step.set === set && step.hand === hand) m = Math.max(m, repPeak)
    return m || undefined
  }
  // Nach jedem Zug: wie lange er wirklich im Ziel war
  const lastRep = step?.kind === 'work' ? undefined : results.at(-1)
  const lastBlock = lastRep && blocks[lastRep.block]
  const lastTarget = lastRep && lastBlock ? loadFor(lastBlock, lastRep.hand ?? 'both') : undefined
  const holdNote =
    lastRep && lastBlock && lastTarget ? (
      <p className={`ft-hold ${repHit(lastRep, lastBlock) ? 'ok' : 'low'}`}>
        Letzter Zug{lastRep.hand && lastRep.hand !== 'both' ? ` ${lastRep.hand === 'left' ? 'links' : 'rechts'}` : ''}: <b>{fmtHold(lastRep.holdSec ?? 0)} von {lastBlock.hangSec} s im Ziel</b>
      </p>
    ) : null
  const upcoming = blocks.map((b, i) => ({ b, i })).filter(({ i }) => i > curBlock)
  const doneBlocks = blocks.map((b, i) => ({ b, i })).filter(({ i }) => i < curBlock && results.some((r) => r.block === i))

  if (endedAt > 0 && session && session.status !== 'done')
    return (
      <div className="page tracker">
        <div className="trk-head">
          <b>{finished ? 'Fertig' : 'Training beendet'}</b>
          <span className="trk-clock">{fmtDuration(Math.max(1, Math.round((endedAt - (startedAt || endedAt)) / 60000)))}</span>
        </div>
        <div className="trk-kpis">
          <div>
            <b>
              {doneWork}/{workSteps}
            </b>
            <span>Züge</span>
          </div>
          <div>
            <b>{results.length}</b>
            <span>gemessen</span>
          </div>
          <div>
            <b>{clock(pullSec)}</b>
            <span>Zugzeit</span>
          </div>
        </div>
        <Rating quality={quality} setQuality={setQuality} rpe={rpe} setRpe={setRpe} />
        <PainInput areas={['finger', 'elbow']} value={pain} onChange={setPain} />
        <NoteField value={notes} onChange={setNotes} placeholder="Haut, Finger, Gefühl …" share={share} onShare={setShare} />
        {err && <p className="error">{err}</p>}
        <button className="trk-save" disabled={saving} onClick={saveResults}>
          {saving ? 'Speichere …' : '✓ Training speichern'}
        </button>
        <button className="btn" disabled={saving} onClick={resumeTraining}>
          ▶ Training fortsetzen
        </button>
        <button className={`btn ${sureCancel ? 'danger' : ''}`} onClick={() => (sureCancel ? cancel() : setSureCancel(true))}>
          {sureCancel ? 'Wirklich verwerfen? Nichts wird gespeichert' : 'Verwerfen'}
        </button>
      </div>
    )

  if (land && !finished && steps.length > 0 && session?.status !== 'done') {
    const pre = stepIdx < 0 // noch nicht gestartet: gleiche Ansicht, Start-Knopf und Aufwärm-Hinweis
    const PH_BG: Record<string, string> = { prep: '#b45309', work: '#15803d', rest: '#1d4ed8', long: '#6d28d9', block: '#6d28d9', switch: '#0e7490' }
    const isWork = step?.kind === 'work'
    return (
      <div className="ftl" style={{ background: PH_BG[ph ?? ''] ?? '#1e293b' }}>
        {cw && cw.hand !== 'both' && <div className={`hang-edge ${cw.hand} ${isWork ? '' : 'next'}`} />}
        <div className="ftl-top">
          <b>{session ? session.title : 'Freie Messung'}</b>
          <span className="ftl-dev">
            <span className={`dot ${dev.status === 'connected' ? 'on' : ''}`} /> {dev.status === 'connected' ? `Progressor${dev.battery ? ` · ${dev.battery}` : ''}` : 'Kein Gerät'}
            {dev.status === 'connected' ? <button onClick={dev.tare}>Tara</button> : <button onClick={dev.connect}>Verbinden</button>}
          </span>
          <span>{pre ? `Dauer ${clock(leftSec)} · ${workSteps} Züge` : `⏱ ${clock(elapsed)} · noch ${clock(leftSec)} · ${doneWork}/${workSteps} Züge`}</span>
        </div>
        <WorkoutProgress dark items={blocks.map((b, i) => ({ label: b.name, total: b.sets, done: i < curBlock ? b.sets : i === curBlock && cw ? cw.set : 0 }))} current={curBlock} />
        <div className="ftl-left">
          <div className="ftl-phase">
            <div className="ftl-phase-txt">
              <span className="ftl-ph">{pre ? 'Bereit?' : ph ? `${PHASE_NAME[ph]}${running ? '' : ' · pausiert'}` : ''}</span>
              {cw && cw.hand !== 'both' && (
                <span className={`ftl-hand ${cw.hand} ${isWork ? '' : 'next'}`}>
                  {isWork ? '' : 'Als Nächstes: '}
                  {cw.hand === 'left' ? '◀ LINKE HAND' : 'RECHTE HAND ▶'}
                </span>
              )}
            </div>
            {pre ? (
              <div className="ftl-sec ftl-total">
                {clock(leftSec)}
                <small>Dauer inkl. Pausen</small>
              </div>
            ) : (
              <div className={`ftl-sec ${soon ? 'soon' : ''}`}>{Math.ceil(remaining)}</div>
            )}
          </div>
          {step && step.sec > 0 && (
            <div className="hang-bar ftl-bar">
              <i style={{ width: `${Math.min(100, (1 - remaining / step.sec) * 100)}%` }} />
            </div>
          )}
          <div className="ftl-chart">
            <div className="ftl-force">
              <div className={`ft-cur ${zone}`}>
                <span>Aktuell{zoneText ? ` · ${zoneText}` : ''}</span>
                <b>
                  {current.toFixed(1)}
                  {zone === 'hi' && <i className="ft-down">▼</i>}
                </b>
                <small>kg{target && isWork ? ` · ${Math.round(pct)} %` : ''}</small>
              </div>
              <div>
                <span>Max Wdh.</span>
                <b>{isWork && repPeak ? repPeak.toFixed(1) : '–'}</b>
                <small>{peakPct ? `${Math.round(peakPct)} % vom Ziel` : 'kg'}</small>
              </div>
              <div>
                <span>
                  Ziel{block?.pct && block.pctOf ? ` · ${block.pct} % ${refLabel(block.pctOf)}` : ''}
                  {adjLabel}
                </span>
                <b className="tgt">{target ?? '–'}</b>
                {adjCtl ?? <small>kg</small>}
              </div>
            </div>
            <canvas ref={canvas} className="live-chart" />
            {holdNote}
          </div>
        </div>
        <div className="ftl-side">
          {lostNote}
          {pre && <WarmupCard routine={session?.finger?.warmup ?? WARMUP_ROUTINE} back={route || 'train'} />}
          {pre && !bluetoothAvailable() && <p className="ftl-note">Bluetooth geht in Safari nicht. Für Live-Messung die App in Bluefy öffnen. Der Timer läuft trotzdem.</p>}
          {block && cw && (
            <BlockCard
              b={block}
              bi={cw.block}
              steps={steps}
              stepIdx={stepIdx}
              cur={cw}
              isWork={isWork}
              target={target}
              adjLabel={adjLabel}
              profile={config.finger}
            />
          )}
          {block && cw && (
            <SetTable title="Max pro Satz" b={block} bi={cw.block} curSet={isWork ? cw.set : -1} setMax={setMax} target={(h) => loadFor(block, h)} compact />
          )}
        </div>
        {(dev.error || err) && <p className="ftl-err">{dev.error || err}</p>}
        {pre ? (
          <div className="hang-ctrl">
            <button className="stop ftl-start" onClick={start}>▶ Start</button>
            {session && <button onClick={cancel}>✕ Zurück</button>}
          </div>
        ) : (
        <div className="hang-ctrl">
          {running ? <button onClick={pause}>❚❚ Pause</button> : <button onClick={start}>▶ Fortsetzen</button>}
          <button onClick={skip}>⏭ Überspringen</button>
          <button onClick={redoRep} disabled={lastWorkIdx() < 0}>↺ Wdh.</button>
          <button onClick={redoBlock} disabled={lastWorkIdx() < 0}>⏮ Übung</button>
          {running ? (
            <button className="stop" onClick={pause}>■ Beenden</button>
          ) : session && doneWork > 0 ? (
            <button className="stop" onClick={() => setEndedAt(Date.now())}>✓ Abschliessen</button>
          ) : null}
          {!running && session && (
            <button className={sureCancel ? 'danger' : ''} onClick={() => (sureCancel ? cancel() : setSureCancel(true))}>
              {sureCancel ? 'Wirklich abbrechen?' : '✕ Abbrechen'}
            </button>
          )}
        </div>
        )}
      </div>
    )
  }
  return (
    <div className={`page trainer ft ${step?.kind ?? ''}`}>
      <div className="ft-head">
        <b>{session ? session.title : 'Freie Messung'}</b>
        {startedAt > 0 && <span className="muted">⏱ {clock(elapsed)}</span>}
      </div>
      <div className="device-bar">
        {dev.status === 'connected' ? (
          <>
            <span className="dot on" /> Progressor {dev.battery && <span className="muted">· {dev.battery}</span>}
            <button className="btn small" onClick={dev.tare}>
              Tara
            </button>
            <button className="btn small" onClick={dev.disconnect}>
              Trennen
            </button>
          </>
        ) : (
          <>
            <span className="dot" /> {dev.status === 'connecting' ? 'Verbinde…' : lost ? 'Verbindung verloren' : 'Kein Gerät'}
            <button className="btn small primary" onClick={dev.connect} disabled={dev.status === 'connecting'}>
              Progressor verbinden
            </button>
          </>
        )}
      </div>
      {!bluetoothAvailable() && (
        <p className="hint">Bluetooth geht in Safari nicht. Für Live-Messung die App in Bluefy öffnen. Der Timer funktioniert trotzdem.</p>
      )}
      {saved && !running && stepIdx >= 0 && !finished && dev.status !== 'connected' && (
        <p className="hint">Training fortgesetzt. Progressor neu verbinden, dann ▶ Fortsetzen.</p>
      )}
      {dev.error && <p className="error">{dev.error}</p>}
      {lostNote}

      {blocks.length > 0 && (
        <WorkoutProgress
          items={blocks.map((b, i) => ({
            label: b.name,
            total: b.sets,
            done: i < curBlock ? b.sets : i === curBlock && cw ? cw.set : 0,
          }))}
          current={curBlock}
        />
      )}

      {steps.length > 0 && (
        <div className={`ft-phase ${ph ?? 'idle'}`}>
          <div className="ft-phase-top">
            <span>{finished ? 'Fertig 💪' : ph ? `${PHASE_NAME[ph]}${running ? '' : ' · pausiert'}` : 'Bereit?'}</span>
          </div>
          {cw && !finished && cw.hand !== 'both' && (
            <div className={`ft-handbig ${cw.hand} ${step?.kind === 'work' ? '' : 'next'}`}>
              {step?.kind === 'work' ? '' : 'Als Nächstes: '}
              {cw.hand === 'left' ? '◀ LINKE HAND' : 'RECHTE HAND ▶'}
            </div>
          )}
          {!finished && <div className={`ft-sec ${soon ? 'soon' : ''}`}>{stepIdx < 0 ? '–' : Math.ceil(remaining)}</div>}
          {block && cw && !finished && (
            <div className="ft-what">
              <b>
                {step?.kind === 'work' ? '' : 'Als Nächstes: '}
                {block.name}
              </b>
              <span>
                Satz {cw.set + 1}/{block.sets} · Wdh. {cw.rep + 1}/{block.reps} · {block.hangSec} s
                {gripOf(block.device, block.hold) ? ` · ${gripOf(block.device, block.hold)!.name}` : `${block.grip ? ` · ${block.grip}` : ''}${block.edgeMm ? ` ${block.edgeMm} mm` : ''}`}
              </span>
              {target ? (
                <span className="ft-target">
                  Ziel {target} kg{block.pct ? ` (${block.pct} % ${refLabel(block.pctOf)}${block.balanced ? ' der schwächeren Hand' : ''})` : ''}
                  {adjLabel && ` · angepasst${adjLabel}`}
                </span>
              ) : null}
              {block.test && <span>{block.test === 'cf' ? 'CF-Test: jede Wiederholung voll ziehen' : 'Max-Test: voll ziehen'}</span>}
              <span className="ft-detail">{blockSummary(block)}</span>
              {block.notes && <span className="ft-detail">{block.notes}</span>}
              <GripSketch device={block.device} hold={block.hold} grip={block.grip} height={130} />
            </div>
          )}
          {step && step.sec > 0 && !finished && (
            <div className="ft-bar">
              <i style={{ width: `${Math.min(100, (1 - remaining / step.sec) * 100)}%` }} />
            </div>
          )}
        </div>
      )}

      <div className="ft-force">
        <div className={`ft-cur ${zone}`}>
          <span>Aktuell{zoneText ? ` · ${zoneText}` : ''}</span>
          <b>
            {current.toFixed(1)}
            {zone === 'hi' && <i className="ft-down">▼</i>}
          </b>
          <small>kg{target && step?.kind === 'work' ? ` · ${Math.round(pct)} %` : ''}</small>
        </div>
        <div>
          <span>Max Wdh.</span>
          <b>{step?.kind === 'work' && repPeak ? repPeak.toFixed(1) : '–'}</b>
          <small>{peakPct ? `${Math.round(peakPct)} % vom Ziel` : 'kg'}</small>
        </div>
        <div>
          <span>Ziel{adjLabel}</span>
          <b className="tgt">{target ?? '–'}</b>
          {adjCtl ?? <small>kg</small>}
        </div>
      </div>
      <canvas ref={canvas} className="live-chart" />
      {holdNote}

      {block && cw && (
        <SetTable
          title={`Max pro Satz · ${block.name}`}
          b={block}
          bi={cw.block}
          curSet={step?.kind === 'work' ? cw.set : -1}
          setMax={setMax}
          target={(h) => loadFor(block, h)}
        />
      )}

      <div className="ft-stats">
        <div>
          <b>
            {doneWork}/{workSteps}
          </b>
          <span>Züge</span>
        </div>
        <div>
          <b>{clock(pullSec)}</b>
          <span>Zugzeit</span>
        </div>
        <div>
          <b>{clock(leftSec)}</b>
          <span>noch</span>
        </div>
      </div>

      {stepIdx < 0 && steps.length > 0 && session?.status !== 'done' && <WarmupCard routine={session?.finger?.warmup ?? WARMUP_ROUTINE} back={route || 'train'} />}

      <div className="actions">
        {steps.length > 0 && !finished && (
          <>
            {running ? (
              <button className="btn big" onClick={pause}>
                ❚❚ Pause
              </button>
            ) : (
              <button className="btn big primary" onClick={start}>
                ▶ {stepIdx < 0 ? 'Start' : 'Fortsetzen'}
              </button>
            )}
            {stepIdx >= 0 && (
              <button className="btn" onClick={skip}>
                Überspringen ⏭
              </button>
            )}
            {stepIdx >= 0 && lastWorkIdx() >= 0 && (
              <>
                <button className="btn" onClick={redoRep}>
                  ↺ Wdh. nochmals
                </button>
                <button className="btn" onClick={redoBlock}>
                  ⏮ Übung neu
                </button>
              </>
            )}
          </>
        )}
        {session && session.status !== 'done' && doneWork > 0 && !running && !finished && (
          <button className="btn primary" onClick={() => setEndedAt(Date.now())}>
            Beenden & abschliessen
          </button>
        )}
        {session && stepIdx >= 0 && !running && (
          <button className={`btn ${sureCancel ? 'danger' : ''}`} onClick={() => (sureCancel ? cancel() : setSureCancel(true))}>
            {sureCancel ? 'Wirklich abbrechen? Nichts wird gespeichert' : '✕ Training abbrechen'}
          </button>
        )}
      </div>
      {err && <p className="error">{err}</p>}

      {upcoming.length > 0 && (
        <section>
          <h3>Noch offen</h3>
          {upcoming.map(({ b, i }) => (
            <div key={i} className="ft-up">
              <b>{b.name}</b>
              <span className="muted">
                {gripOf(b.device, b.hold) ? `${gripOf(b.device, b.hold)!.name} · ` : ''}
                {b.sets}×{b.reps} · {b.hangSec}/{b.restSec} s{handsOf(b).length > 1 ? ' · L+R' : ''}
                {handsOf(b)
                  .map((h) => loadFor(b, h))
                  .filter(Boolean).length
                  ? ` · Ziel ${[...new Set(handsOf(b).map((h) => loadFor(b, h)).filter(Boolean))].join('/')} kg`
                  : ''}
              </span>
            </div>
          ))}
        </section>
      )}

      {doneBlocks.length > 0 && (
        <section>
          <h3>Erledigt</h3>
          {doneBlocks.map(({ b, i }) => (
            <SetTable key={i} title={b.name} b={b} bi={i} curSet={-1} setMax={setMax} target={(h) => loadFor(b, h)} compact />
          ))}
        </section>
      )}

      {results.length > 0 && (
        <details className="ft-details">
          <summary>Alle Wiederholungen ({results.length})</summary>
          <table className="results">
            <thead>
              <tr>
                <th>Block</th>
                <th>Satz/Wdh</th>
                <th>Hand</th>
                <th>Peak</th>
                <th>Ø</th>
                <th>Im Ziel</th>
              </tr>
            </thead>
            <tbody>
              {[...results]
                .sort((a, b) => a.block - b.block || a.set - b.set || a.rep - b.rep)
                .map((r, i) => (
                  <tr key={i}>
                    <td>{blocks[r.block]?.name}</td>
                    <td>
                      {r.set + 1}/{r.rep + 1}
                    </td>
                    <td>{r.hand === 'left' ? 'L' : r.hand === 'right' ? 'R' : '–'}</td>
                    <td>{r.peakKg.toFixed(1)}</td>
                    <td>{r.avgKg.toFixed(1)}</td>
                    <td>{r.holdSec !== undefined ? `${fmtHold(r.holdSec)} s` : '–'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}

/** Maximaler Zug je Satz (und Hand), eingefärbt im Vergleich zum Ziel. */
const HAND_MODE: Record<string, string> = { alternate: 'einarmig abwechselnd', left: 'nur links', right: 'nur rechts', each: 'L + R je Wiederholung', eachSet: 'Satz links, dann rechts', both: 'beidhändig' }

/** Prozentangabe klar machen: wie viel Prozent wovon (CF oder Max-Kraft) und welcher Wert dahinter steckt. */
function RefLine({ b, hand, profile }: { b: FingerBlock; hand: string; profile?: FingerProfile }) {
  if (!b.pct || !b.pctOf) return null
  const v = refVals(profile, refKey(b))
  const l = refValue(v, b.pctOf, 'left')
  const r = refValue(v, b.pctOf, 'right')
  const ref = b.balanced && l && r ? Math.min(l, r) : hand === 'left' ? l : hand === 'right' ? r : l ?? r
  return (
    <div className={`ftl-ref ${b.pctOf}`}>
      <b>{b.pct} %</b>
      <span>
        {b.pctOf === 'cf' ? 'der Critical Force (CF)' : 'der Maximalkraft (MVC)'}
        {ref ? (
          <small>
            {refLabel(b.pctOf)} {b.balanced ? 'schwächere Hand' : hand === 'left' ? 'links' : hand === 'right' ? 'rechts' : ''} {ref} kg
          </small>
        ) : null}
      </span>
    </div>
  )
}

/** Rechte Spalte im Querformat: Übung kompakt, Sätze und Wiederholungen als Punkte, Ziel mit Bezug, Griff nur als Skizze. */
function BlockCard({
  b,
  bi,
  steps,
  stepIdx,
  cur,
  isWork,
  target,
  adjLabel,
  profile,
}: {
  b: FingerBlock
  bi: number
  steps: Step[]
  stepIdx: number
  cur: Extract<Step, { kind: 'work' }>
  isWork: boolean
  target?: number
  adjLabel: string
  profile?: FingerProfile
}) {
  const curIdx = steps.indexOf(cur)
  const work = steps.map((st, i) => ({ st, i })).filter((x): x is { st: Extract<Step, { kind: 'work' }>; i: number } => x.st.kind === 'work' && x.st.block === bi)
  const sets = Array.from({ length: b.sets }, (_, set) => work.filter((x) => x.st.set === set))
  return (
    <div className="hang-info ftl-info ftl-card">
      <div className="ftl-card-head">
        <span className="hang-tag">{isWork ? 'Jetzt' : 'Als Nächstes'}</span>
        <b>{b.name}</b>
      </div>
      <div className="ftl-chips">
        <div>
          <span>Satz</span>
          <b>
            {cur.set + 1}
            <small>/{b.sets}</small>
          </b>
        </div>
        <div>
          <span>Wdh.</span>
          <b>
            {cur.rep + 1}
            <small>/{b.reps}</small>
          </b>
        </div>
        <div>
          <span>Zug / Pause</span>
          <b>
            {b.hangSec}
            <small> s</small> / {b.restSec}
            <small> s</small>
          </b>
        </div>
        {b.sets > 1 && (
          <div>
            <span>Satzpause</span>
            <b>{fmtSecShort(b.setRestSec || b.restSec)}</b>
          </div>
        )}
      </div>
      <div className="ftl-dots" aria-label="Sätze und Wiederholungen">
        <div className="ftl-dots-mode">{HAND_MODE[b.hand] ?? ''}</div>
        {sets.map((reps, set) => (
          <div key={set} className={`ftl-dots-row ${set === cur.set ? 'cur' : ''}`}>
            <span>S{set + 1}</span>
            <div>
              {reps.map(({ st, i }) => (
                <i key={i} className={`${st.hand} ${i < stepIdx || (i === stepIdx && !isWork) ? 'done' : ''} ${i === curIdx ? 'now' : ''}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {b.test ? (
        <div className="ftl-test">{b.test === 'cf' ? 'CF-Test: jede Wiederholung voll ziehen' : 'Max-Test: voll ziehen, bester Wert zählt'}</div>
      ) : target ? (
        <div className="ftl-goal">
          <span className="hang-kg ftl-target">
            {target} kg{adjLabel && <small>{adjLabel}</small>}
          </span>
          <RefLine b={b} hand={cur.hand} profile={profile} />
        </div>
      ) : null}
      {b.notes && <p className="ftl-notes">{b.notes}</p>}
      <GripSketch device={b.device} hold={b.hold} grip={b.grip} height={120} />
    </div>
  )
}
const fmtSecShort = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`)

function SetTable({
  title,
  b,
  bi,
  curSet,
  setMax,
  target,
  compact,
}: {
  title: string
  b: FingerBlock
  bi: number
  curSet: number
  setMax: (bi: number, set: number, hand: string) => number | undefined
  target: (hand: string) => number | undefined
  compact?: boolean
}) {
  const hands = handsOf(b)
  const tone = (kg: number | undefined, t: number | undefined) => (!kg || !t ? '' : kg >= t * 0.95 ? 'ok' : kg >= t * 0.85 ? 'near' : 'low')
  return (
    <div className={`ft-sets ${compact ? 'compact' : ''}`}>
      <div className="ft-sets-title">{title}</div>
      <div className="ft-sets-grid" style={{ gridTemplateColumns: `auto repeat(${b.sets}, 1fr)` }}>
        <span />
        {Array.from({ length: b.sets }, (_, s) => (
          <span key={s} className={`ft-sets-h ${s === curSet ? 'cur' : ''}`}>
            S{s + 1}
          </span>
        ))}
        {hands.map((h) => (
          <Fragment key={h}>
            <span className="ft-sets-h">{handShort(h)}</span>
            {Array.from({ length: b.sets }, (_, s) => {
              const kg = setMax(bi, s, h)
              return (
                <span key={s} className={`ft-cell ${tone(kg, target(h))} ${s === curSet ? 'cur' : ''}`}>
                  {kg ? kg.toFixed(1) : '–'}
                </span>
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}

const round1 = (v: number) => Math.round(v * 10) / 10
const fmtHold = (v: number) => String(v).replace('.', ',')

function draw(c: HTMLCanvasElement | null, samples: Sample[], target: number | undefined, active: boolean, peak?: number) {
  if (!c) return
  // Scharf auf Retina: Canvas an die angezeigte Grösse anpassen
  const dpr = window.devicePixelRatio || 1
  const cw = Math.round(c.clientWidth * dpr)
  const ch = Math.round(c.clientHeight * dpr)
  if (cw && (c.width !== cw || c.height !== ch)) {
    c.width = cw
    c.height = ch
  }
  const g = c.getContext('2d')
  if (!g) return
  const { width: W, height: H } = c
  g.clearRect(0, 0, W, H)
  const now = performance.now()
  const max = Math.max(20, target ? target * 1.3 : 0, ...samples.map((s) => s.kg)) * 1.05
  const pad = 6 * dpr
  const y = (kg: number) => H - pad - (kg / max) * (H - 2 * pad)
  g.font = `${11 * dpr}px -apple-system, system-ui, sans-serif`
  g.lineWidth = 1
  const stepKg = max > 80 ? 20 : 10
  for (let kg = stepKg; kg < max; kg += stepKg) {
    g.strokeStyle = 'rgba(255,255,255,0.07)'
    g.beginPath()
    g.moveTo(0, y(kg))
    g.lineTo(W, y(kg))
    g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.fillText(String(kg), 4 * dpr, y(kg) - 3 * dpr)
  }
  if (samples.length) {
    g.strokeStyle = '#a855f7'
    g.lineWidth = 3 * dpr
    g.lineJoin = 'round'
    g.beginPath()
    samples.forEach((s, i) => {
      const x = W - ((now - s.t) / 10000) * W
      if (i) g.lineTo(x, y(s.kg))
      else g.moveTo(x, y(s.kg))
    })
    g.stroke()
  }
  // Max der laufenden Wiederholung
  if (peak && active) {
    g.strokeStyle = 'rgba(255,255,255,0.7)'
    g.lineWidth = 1 * dpr
    g.setLineDash([3 * dpr, 4 * dpr])
    g.beginPath()
    g.moveTo(0, y(peak))
    g.lineTo(W, y(peak))
    g.stroke()
    g.setLineDash([])
    g.fillStyle = 'rgba(255,255,255,0.85)'
    const t = `Max ${peak.toFixed(1)}`
    g.fillText(t, 30 * dpr, y(peak) + (peak < (target ?? 0) ? 14 : -5) * dpr)
  }
  // Rote Zielgerade mit Wert (in Pausen blasser: Ziel des nächsten Zugs)
  if (target) {
    g.strokeStyle = active ? '#ef4444' : 'rgba(239,68,68,0.45)'
    g.lineWidth = 2.5 * dpr
    g.beginPath()
    g.moveTo(0, y(target))
    g.lineTo(W, y(target))
    g.stroke()
    const label = `Ziel ${target} kg`
    g.font = `600 ${12 * dpr}px -apple-system, system-ui, sans-serif`
    const w = g.measureText(label).width + 10 * dpr
    const ly = Math.max(2 * dpr, y(target) - 20 * dpr)
    g.fillStyle = active ? '#ef4444' : 'rgba(239,68,68,0.55)'
    g.beginPath()
    g.roundRect(W - w - 4 * dpr, ly, w, 17 * dpr, 4 * dpr)
    g.fill()
    g.fillStyle = '#fff'
    g.fillText(label, W - w + 1 * dpr, ly + 12.5 * dpr)
  }
}
