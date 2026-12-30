import { NoteField } from '../components/NoteField'
import { useTrainingMode } from '../lib/training'
import { RpeInput } from '../components/Rating'
import { PainInput, painAreas, painOrNone } from '../components/PainInput'
import type { Pain } from '../lib/types'
import { safeSet } from '../lib/idb'
import { liveChanged } from '../lib/live'
import { useEffect, useRef, useState } from 'react'
import { fmtDuration } from '../lib/dates'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { CampusEntry, CampusItem, CampusRoutine, CampusStyle, Session } from '../lib/types'
import { WorkoutProgress } from '../components/WorkoutProgress'

// Campusboard: frei erfassen oder gespeicherte Routinen Satz für Satz mit Pausentimer durchgehen.

const STYLES: { key: CampusStyle; label: string }[] = [
  { key: 'ladder', label: 'Ladder' },
  { key: 'double', label: 'Doubles' },
  { key: 'bump', label: 'Bumps' },
  { key: 'max', label: 'Max-Reach' },
  { key: 'other', label: 'Andere' },
]
const styleLabel = (k: CampusStyle) => STYLES.find((s) => s.key === k)?.label ?? k
export const RUNG_TYPES = ['Henkel', '30 mm', '25 mm', '20 mm', '15 mm', '10 mm', 'Sloper', 'Pocket']
const PRESETS = ['1-2-3-4-5', '1-3-5', '1-4-7', '1-5-9', '1-3-5-7', '1-4-6-8']
const RUNGS = 9
export const seqText = (seq: number[]) => seq.join('-')
const parseSeq = (t: string) =>
  t
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => n > 0 && n < 30)

interface Live {
  startedAt: number
  routine?: CampusRoutine
  item: number // aktuelle Übung der Routine
  lapAt?: number // Start der Pausenuhr (seit letztem Satz)
  set: number // aktueller Satz (0-basiert)
  restUntil?: number
  entries: CampusEntry[]
  draft: CampusEntry
  planId?: string // gestartet aus einer geplanten Einheit
  timer?: { label: string; until: number } // Countdown für Zeit-Teile aus dem Plan (z.B. Ausklang)
}
const KEY = 'ta-live-campus'
const loadLive = (): Live | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
const emptyDraft = (): CampusEntry => ({ seq: [], style: 'ladder', lead: 'R', reps: 1, ok: true })
const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const leadFor = (it: CampusItem, set: number): 'L' | 'R' => (it.lead === 'alt' ? (set % 2 === 0 ? 'R' : 'L') : it.lead)

export function CampusView({ sub, id }: { sub?: string; id?: string }) {
  const { config } = useStore()
  const [live, setLive] = useState<Live | null>(loadLive)
  const [ending, setEnding] = useState(false)
  useEffect(() => {
    if (live) safeSet(KEY, JSON.stringify(live))
    else localStorage.removeItem(KEY)
    liveChanged()
  }, [live])
  useWakeLock(!!live)
  useTrainingMode(!!live && !ending && sub !== 'routine')

  if (sub === 'routine') return <RoutineEditor key={id} routine={(config.campusRoutines ?? []).find((r) => r.id === id)} />
  if (!live) return <Setup onStart={(routine) => setLive({ startedAt: Date.now(), routine, item: 0, set: 0, entries: [], draft: emptyDraft() })} />
  if (ending) return <Finish live={live} onBack={() => setEnding(false)} onDone={() => (localStorage.removeItem(KEY), setLive(null))} />
  return <Logger live={live} setLive={setLive} onEnd={() => setEnding(true)} />
}

function Setup({ onStart }: { onStart: (r?: CampusRoutine) => void }) {
  const { config } = useStore()
  const list = config.campusRoutines ?? []
  return (
    <div className="page tracker">
      <h2>🪜 Campusboard</h2>
      <button className="trk-save" onClick={() => onStart()}>
        ▶ Freie Session
      </button>
      <div className="trk-label">Meine Routinen</div>
      {list.length === 0 && <p className="muted">Noch keine Routinen. Lege eine an, oder speichere eine freie Session am Ende als Routine.</p>}
      {list.map((r) => (
        <div key={r.id} className="card routine">
          <div className="routine-main">
            <b>{r.name}</b>
            <span className="sub">{r.items.map((it) => `${seqText(it.seq)} ${it.sets}×${it.reps}`).join(' · ')}</span>
          </div>
          <div className="routine-actions">
            <button className="btn primary" onClick={() => onStart(r)}>
              ▶ Start
            </button>
            <button className="btn" onClick={() => go(`campus/routine/${r.id}`)}>
              ✎
            </button>
          </div>
        </div>
      ))}
      <button className="btn" onClick={() => go('campus/routine/neu')}>
        + Neue Routine
      </button>
      <p className="hint">
        Tipp aus Physio-Sicht: Campus nur ausgeruht, gut aufgewärmt und nicht häufiger als 1–2× pro Woche. Bei Schmerzen in Fingern oder Ellbogen sofort aufhören.
      </p>
    </div>
  )
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [active])
  return now
}

function Logger({ live, setLive, onEnd }: { live: Live; setLive: (l: Live) => void; onEnd: () => void }) {
  const { get } = useStore()
  const plan = live.planId ? get(live.planId) : undefined
  const now = useNow(true)
  const timerLeft = live.timer ? Math.ceil((live.timer.until - now) / 1000) : 0
  const el = Math.max(0, Math.floor((now - live.startedAt) / 1000))
  const clock = `${Math.floor(el / 3600)}:${String(Math.floor(el / 60) % 60).padStart(2, '0')}:${String(el % 60).padStart(2, '0')}`
  const r = live.routine
  const it = r?.items[live.item]
  const lapSec = Math.max(0, Math.floor((now - (live.lapAt ?? live.startedAt)) / 1000))
  const restLeft = live.restUntil ? Math.ceil((live.restUntil - now) / 1000) : 0
  const beeped = useRef(-1)

  // Countdown-Töne in den letzten 3 Sekunden der Pause
  useEffect(() => {
    if (!live.restUntil) return
    if (restLeft <= 3 && restLeft >= 0 && beeped.current !== restLeft) {
      beeped.current = restLeft
      beep(restLeft === 0 ? 880 : 600, restLeft === 0 ? 350 : 120)
    }
    if (restLeft <= 0) setLive({ ...live, restUntil: undefined })
  }, [restLeft, live, setLive])
  useEffect(() => {
    if (!live.timer) return
    if (timerLeft <= 3 && timerLeft >= 0 && beeped.current !== 100 + timerLeft) {
      beeped.current = 100 + timerLeft
      beep(timerLeft === 0 ? 880 : 600, timerLeft === 0 ? 350 : 120)
    }
    if (timerLeft <= 0) setLive({ ...live, timer: undefined })
  }, [timerLeft, live, setLive])

  const logRoutineSet = (ok: boolean) => {
    if (!it) return
    const entry: CampusEntry = { seq: it.seq, style: it.style, lead: leadFor(it, live.set), reps: it.reps, ok, ...(it.rung ? { rung: it.rung } : {}) }
    let item = live.item
    let set = live.set + 1
    if (set >= it.sets) {
      item += 1
      set = 0
    }
    const done = !r || item >= r.items.length
    const rest = done ? 0 : it.restSec
    setLive({ ...live, entries: [entry, ...live.entries], item, set, restUntil: rest ? Date.now() + rest * 1000 : undefined, lapAt: Date.now() })
  }
  const skipItem = () => setLive({ ...live, item: live.item + 1, set: 0, restUntil: undefined })

  const d = live.draft
  const setDraft = (p: Partial<CampusEntry>) => setLive({ ...live, draft: { ...d, ...p } })
  const saveFree = () => {
    if (!d.seq.length) return
    setLive({ ...live, entries: [{ ...d }, ...live.entries], draft: { ...d, ok: true }, lapAt: Date.now() })
  }
  const again = (i: number) => setLive({ ...live, entries: [{ ...live.entries[i] }, ...live.entries] })
  const del = (i: number) => setLive({ ...live, entries: live.entries.filter((_, j) => j !== i) })
  const routineDone = r && live.item >= r.items.length

  return (
    <div className="page tracker">
      <div className="trk-head">
        <button className="trk-back" onClick={() => go('tracker')} aria-label="Zurück">
          ‹
        </button>
        <b>🪜 {r ? r.name : 'Campusboard'}</b>
        <span className="muted">Gesamt {clock}</span>
      </div>
      {!live.restUntil && (
        <button className="lap-clock" onClick={() => setLive({ ...live, lapAt: Date.now() })} aria-label="Pausenuhr zurücksetzen">
          <span>{live.entries.length ? 'Pause seit letztem Satz' : 'Stoppuhr'}</span>
          <b>{fmtClock(lapSec)}</b>
          <i className={lapSec < 2 ? 'spin' : ''}>↺</i>
        </button>
      )}

      {plan && (
        <details className="card plan-card" open={!live.entries.length || !!routineDone}>
          <summary>📋 Plan: {plan.title}</summary>
          {plan.notes && <p className="plan-rules">{plan.notes}</p>}
          <ol>
            {(plan.exercises ?? []).map((e, i) => (
              <li key={i}>
                <span>
                  {e.name}
                  {e.sets ? ` · ${e.sets}×` : ''}
                  {e.notes ? ` · ${e.notes}` : ''}
                </span>
                {e.durationSec ? (
                  <button className="btn small" onClick={() => setLive({ ...live, timer: { label: e.name.split(':')[0], until: Date.now() + e.durationSec! * 1000 } })}>
                    ▶ {fmtClock(e.durationSec)}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        </details>
      )}
      {live.timer && timerLeft > 0 && (
        <div className="campus-rest plan-timer" onClick={() => setLive({ ...live, timer: undefined })}>
          <span>{live.timer.label}</span>
          <b>{fmtClock(timerLeft)}</b>
          <span className="muted">antippen zum Beenden</span>
        </div>
      )}
      {live.restUntil && restLeft > 0 && (
        <div className="campus-rest" onClick={() => setLive({ ...live, restUntil: undefined })}>
          <span>Pause</span>
          <b>
            {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}
          </b>
          <span className="muted">antippen zum Überspringen</span>
        </div>
      )}

      {r && (
        <WorkoutProgress
          items={r.items.map((x, i) => ({ label: x.seq.join('-'), total: x.sets, done: i < live.item ? x.sets : i === live.item ? live.set : 0 }))}
          current={live.item}
        />
      )}
      {r && it && (
        <div className={`campus-item ${live.restUntil ? 'is-next' : ''}`}>
          {live.restUntil && <span className="next-tag">Als Nächstes</span>}
          <b className="campus-seq">{it.seq.join(' → ')}</b>
          <span>
            {it.rung ? `${it.rung} · ` : ''}
            {styleLabel(it.style)} · {it.reps}× · <b>{leadFor(it, live.set) === 'L' ? 'links' : 'rechts'} greift zuerst</b>
            {it.note ? ` · ${it.note}` : ''}
          </span>
          <div className="trk-results" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button style={{ background: '#22c55e', color: '#05230f' }} onClick={() => logRoutineSet(true)}>
              ✓ Geschafft
            </button>
            <button style={{ background: '#475569', color: '#fff' }} onClick={() => logRoutineSet(false)}>
              ✗ Nicht sauber
            </button>
          </div>
          <CampusBoard seq={it.seq} lead={leadFor(it, live.set)} style={it.style} rung={it.rung} />
          <button className="btn small" onClick={skipItem}>
            Übung überspringen ⏭
          </button>
        </div>
      )}
      {routineDone && (
        <p className="campus-done">
          Routine fertig 💪 {plan?.exercises?.some((e) => e.durationSec) ? 'Jetzt noch der Ausklang aus dem Plan oben (mit Timer), dann Session beenden.' : 'Du kannst noch frei weiter erfassen oder die Session beenden.'}
        </p>
      )}

      {(!r || routineDone) && (
        <>
          <div className="trk-label">Art</div>
          <div className="trk-chips wrap">
            {STYLES.map((s) => (
              <button key={s.key} className={d.style === s.key ? 'on' : ''} onClick={() => setDraft({ style: s.key })}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="trk-label">Sprossen antippen (Reihenfolge, erste = Start beider Hände) · Blau = links, Rot = rechts</div>
          <CampusBoard seq={d.seq} lead={d.lead} style={d.style} onTap={(n) => setDraft({ seq: [...d.seq, n] })} rung={d.rung} />
          <div className="campus-seqbar">
            <b>{d.seq.length ? d.seq.join(' → ') : '–'}</b>
            <button className="btn small" onClick={() => setDraft({ seq: d.seq.slice(0, -1) })} disabled={!d.seq.length}>
              ⌫
            </button>
            <button className="btn small" onClick={() => setDraft({ seq: [] })} disabled={!d.seq.length}>
              ✕
            </button>
          </div>
          <div className="trk-chips">
            {PRESETS.map((p) => (
              <button key={p} className={seqText(d.seq) === p ? 'on' : ''} onClick={() => setDraft({ seq: parseSeq(p) })}>
                {p}
              </button>
            ))}
          </div>
          <div className="trk-label">Sprossenart</div>
          <div className="trk-chips wrap">
            {RUNG_TYPES.map((r) => (
              <button key={r} className={d.rung === r ? 'on' : ''} onClick={() => setDraft({ rung: d.rung === r ? undefined : r })}>
                {r}
              </button>
            ))}
          </div>
          <div className="seg">
            <button className={d.lead === 'L' ? 'on' : ''} onClick={() => setDraft({ lead: 'L' })}>
              Links zuerst
            </button>
            <button className={d.lead === 'R' ? 'on' : ''} onClick={() => setDraft({ lead: 'R' })}>
              Rechts zuerst
            </button>
          </div>
          <div className="trk-att">
            <button onClick={() => setDraft({ reps: Math.max(1, d.reps - 1) })}>−</button>
            <div>
              <b>{d.reps}</b>
              <span>Wiederholungen</span>
            </div>
            <button onClick={() => setDraft({ reps: d.reps + 1 })}>+</button>
          </div>
          <div className="trk-results" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button className={d.ok ? 'sel' : ''} style={{ background: '#22c55e', color: '#05230f' }} onClick={() => setDraft({ ok: true })}>
              ✓ Geschafft
            </button>
            <button className={!d.ok ? 'sel' : ''} style={{ background: '#475569', color: '#fff' }} onClick={() => setDraft({ ok: false })}>
              ✗ Nicht sauber
            </button>
          </div>
          <button className="trk-save" disabled={!d.seq.length} onClick={saveFree}>
            + Speichern
          </button>
        </>
      )}

      <div className="trk-label">
        Heute · {live.entries.length} Sätze · {live.entries.filter((e) => e.ok).length} sauber
      </div>
      {live.entries.map((e, i) => (
        <CampusRow key={i} e={e} onAgain={() => again(i)} onDelete={() => del(i)} />
      ))}
      <button className="btn trk-end" onClick={onEnd}>
        ■ Session beenden
      </button>
    </div>
  )
}

/**
 * Gezeichnetes Campusboard (Frontansicht, Sprosse 1 unten). Sprossen antippen fügt sie der Sequenz hinzu.
 * Gewählte Sprossen zeigen Reihenfolge und Hand (abwechselnd, beginnend mit der Starthand).
 */
type Mark = { rung: number; hand: 'L' | 'R'; n: number }

/** Griffe je Art: Ladder abwechselnd, Doubles beide Hände zusammen, Bumps nur Führhand, Max-Reach aus Matchposition. */
function marksFor(seq: number[], lead: 'L' | 'R', style: CampusStyle): Mark[] {
  const other = lead === 'L' ? 'R' : 'L'
  if (!seq.length) return []
  if (style === 'double')
    return seq.flatMap((r, i) => [
      { rung: r, hand: 'L' as const, n: i + 1 },
      { rung: r, hand: 'R' as const, n: i + 1 },
    ])
  // Start: beide Hände auf der ersten Sprosse (n = 0). lead = Hand, die zuerst weitergreift.
  const start: Mark[] = [
    { rung: seq[0], hand: 'L', n: 0 },
    { rung: seq[0], hand: 'R', n: 0 },
  ]
  if (style === 'bump' || style === 'max')
    // Bumps: Führhand bumpt Sprosse für Sprosse. Max-Reach: Führhand greift so weit wie möglich. Andere Hand bleibt.
    return [...start, ...seq.slice(1).map((r, i) => ({ rung: r, hand: lead, n: i + 1 }))]
  // Ladder: abwechselnd, die Führhand greift zuerst weiter
  return [...start, ...seq.slice(1).map((r, i) => ({ rung: r, hand: i % 2 === 0 ? lead : other, n: i + 1 }))]
}

const STYLE_HINT: Record<CampusStyle, string> = {
  ladder: 'Ladder: beide Hände starten auf der ersten Sprosse, dann abwechselnd weitergreifen (1R = erster Zug rechts)',
  double: 'Doubles: beide Hände gleichzeitig von Sprosse zu Sprosse (dynamisch)',
  bump: 'Bumps: gematcht starten, die Führhand bumpt Sprosse für Sprosse, die andere Hand bleibt',
  max: 'Max-Reach: gematcht starten, Führhand greift maximal weit',
  other: 'Freie Sequenz',
}

/**
 * Gezeichnetes Campusboard (Frontansicht, Sprosse 1 unten). Sprossen antippen fügt sie der Sequenz hinzu.
 * Die Skizze zeigt je nach Art, welche Hand wohin greift (blau = links, rot = rechts).
 */
function CampusBoard({
  seq,
  lead = 'R',
  style = 'ladder',
  onTap,
  rung,
}: {
  seq: number[]
  lead?: 'L' | 'R'
  style?: CampusStyle
  onTap?: (n: number) => void
  rung?: string
}) {
  const W = 300
  const top = 26
  const gap = 34
  const H = top + gap * RUNGS + 18
  const y = (n: number) => top + (RUNGS - n) * gap + gap / 2
  const hx = (h: 'L' | 'R') => (h === 'L' ? 112 : 188)
  const marks = marksFor(seq, lead, style)
  const path = (h: 'L' | 'R') => marks.filter((m) => m.hand === h)
  return (
    <>
      <svg className="campus-board" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Campusboard">
        <defs>
          <linearGradient id="wood" x1="0" x2="1">
            <stop offset="0" stopColor="#5b3a1e" />
            <stop offset=".5" stopColor="#7a5230" />
            <stop offset="1" stopColor="#5b3a1e" />
          </linearGradient>
          <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 10 5 0 10z" fill="#fff" fillOpacity=".8" />
          </marker>
        </defs>
        <rect x="40" y="6" width={W - 80} height={H - 12} rx="10" fill="url(#wood)" />
        {rung && (
          <text x={W / 2} y="20" textAnchor="middle" className="cb-type">
            {rung}
          </text>
        )}
        {Array.from({ length: RUNGS }, (_, i) => i + 1).map((n) => {
          const on = seq.includes(n)
          return (
            <g key={n} onClick={onTap ? () => onTap(n) : undefined} className={onTap ? 'cb-tap' : ''}>
              <rect x="0" y={y(n) - gap / 2} width={W} height={gap} fill="transparent" />
              <rect x="54" y={y(n) - 6} width={W - 108} height="12" rx="4" fill={on ? '#f59e0b' : '#d6c2a1'} stroke="#3b2612" strokeWidth="1" />
              <text x="22" y={y(n) + 5} textAnchor="middle" className={`cb-num ${on ? 'on' : ''}`}>
                {n}
              </text>
            </g>
          )
        })}
        {(['L', 'R'] as const).map((h) => {
          const pts = path(h)
          if (pts.length < 2) return null
          return (
            <polyline
              key={h}
              points={pts.map((m) => `${hx(h)},${y(m.rung)}`).join(' ')}
              fill="none"
              stroke="#fff"
              strokeOpacity=".7"
              strokeWidth="2"
              strokeDasharray={style === 'double' ? undefined : '4 4'}
              markerEnd="url(#arrow)"
            />
          )
        })}
        {marks.map((m, i) => (
          <g key={i} pointerEvents="none">
            <circle cx={hx(m.hand)} cy={y(m.rung)} r="12" fill={m.hand === 'L' ? '#3b82f6' : '#ef4444'} stroke="#fff" strokeWidth="2" />
            <text x={hx(m.hand)} y={y(m.rung) + 4} textAnchor="middle" className="cb-hand">
              {m.n ? `${m.n}${m.hand}` : m.hand}
            </text>
          </g>
        ))}
      </svg>
      <p className="hint cb-hint">{STYLE_HINT[style]}</p>
    </>
  )
}

export function CampusRow({ e, onAgain, onDelete }: { e: CampusEntry; onAgain?: () => void; onDelete?: () => void }) {
  return (
    <div className="trk-row">
      <span className="dot" style={{ background: e.ok ? '#22c55e' : '#475569' }} />
      <span className="trk-row-main">
        <b>{e.seq.join('-')}</b>
        <span className="sub">
          {[e.rung, styleLabel(e.style), `${e.reps}×`, `${e.lead === 'L' ? 'links' : 'rechts'} zuerst`].filter(Boolean).join(' · ')}
          {e.note ? ` · ${e.note}` : ''}
        </span>
      </span>
      <span className="trk-res" style={{ color: e.ok ? '#22c55e' : 'var(--muted)' }}>
        {e.ok ? '✓' : '✗'}
      </span>
      {onAgain && (
        <button className="icon trk-again" onClick={onAgain} aria-label="Nochmal">
          ↻
        </button>
      )}
      {onDelete && (
        <button className="icon trk-again" onClick={onDelete} aria-label="Löschen">
          ✕
        </button>
      )}
    </div>
  )
}

function Finish({ live, onBack, onDone }: { live: Live; onBack: () => void; onDone: () => void }) {
  const { save, config, saveConfig, get } = useStore()
  const plan = live.planId ? get(live.planId) : undefined
  const [pain, setPain] = useState<Pain>({})
  const [share, setShare] = useState(false)
  const [rpe, setRpe] = useState<number>()
  const [notes, setNotes] = useState('')
  const [asRoutine, setAsRoutine] = useState(false)
  const [rName, setRName] = useState('Meine Campus-Routine')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [end] = useState(() => Date.now())
  const min = Math.max(1, Math.round((end - live.startedAt) / 60000))
  const entries = [...live.entries].reverse()

  const submit = async () => {
    setBusy(true)
    setErr('')
    const st = new Date(live.startedAt)
    const pad = (n: number) => String(n).padStart(2, '0')
    const s: Session = {
      ...(plan ?? {}),
      id: plan?.id ?? newId(),
      date: `${st.getFullYear()}-${pad(st.getMonth() + 1)}-${pad(st.getDate())}`,
      time: `${pad(st.getHours())}:${pad(st.getMinutes())}`,
      section: 'climbing',
      type: 'campus',
      status: 'done',
      title: plan?.title ?? live.routine?.name ?? 'Campusboard',
      durationMin: min,
      rpe,
      source: plan?.source ?? 'app',
      campus: { entries, ...(live.routine ? { routine: live.routine.name, routineId: live.routine.id } : {}) },
    }
    Object.assign(s, painOrNone(pain))
    if (notes.trim()) s.comment = notes.trim()
    if (notes.trim() && share) s.stravaNote = true
    try {
      if (asRoutine && entries.length) {
        // Gleiche Sequenzen zu Sätzen zusammenfassen
        const items: CampusItem[] = []
        for (const e of entries) {
          const last = items.at(-1)
          if (last && seqText(last.seq) === seqText(e.seq) && last.style === e.style && last.reps === e.reps && last.rung === e.rung) last.sets++
          else items.push({ seq: e.seq, style: e.style, lead: e.lead ?? 'R', reps: e.reps, sets: 1, restSec: 180, ...(e.rung ? { rung: e.rung } : {}) })
        }
        await saveConfig({ ...config, campusRoutines: [...(config.campusRoutines ?? []), { id: newId(), name: rName, items }] })
      }
      await save(s, plan)
      onDone()
      go(`s/${s.id}`)
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }

  return (
    <div className="page tracker">
      <div className="trk-head">
        <b>Campus beenden</b>
        <span className="trk-clock">{fmtDuration(min)}</span>
      </div>
      <div className="trk-kpis">
        <div>
          <b>{entries.length}</b>
          <span>Sätze</span>
        </div>
        <div>
          <b>{entries.filter((e) => e.ok).length}</b>
          <span>sauber</span>
        </div>
        <div>
          <b>{entries.reduce((a, e) => a + e.reps, 0)}</b>
          <span>Wdh.</span>
        </div>
      </div>
      <RpeInput value={rpe} onChange={setRpe} />
      <PainInput areas={painAreas({ id: '', title: '', type: 'campus' })} value={pain} onChange={setPain} />
      <NoteField value={notes} onChange={setNotes} placeholder="Finger, Ellbogen, Gefühl …" share={share} onShare={setShare} />
      {!live.routine && entries.length > 0 && (
        <>
          <label className="check">
            <input type="checkbox" checked={asRoutine} onChange={(e) => setAsRoutine(e.target.checked)} /> Als Routine speichern
          </label>
          {asRoutine && <input value={rName} onChange={(e) => setRName(e.target.value)} />}
        </>
      )}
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

function RoutineEditor({ routine }: { routine?: CampusRoutine }) {
  const { config, saveConfig } = useStore()
  const [name, setName] = useState(routine?.name ?? 'Campus Basis')
  const [items, setItems] = useState<CampusItem[]>(routine?.items ?? [{ seq: [1, 3, 5], style: 'ladder', lead: 'alt', sets: 4, reps: 1, restSec: 180 }])
  const [texts, setTexts] = useState(() => items.map((i) => seqText(i.seq)))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const list = config.campusRoutines ?? []
  const upd = (i: number, p: Partial<CampusItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)))

  const persist = async (next: CampusRoutine[]) => {
    setBusy(true)
    try {
      await saveConfig({ ...config, campusRoutines: next })
      go('campus')
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }
  const saveIt = () => {
    const r: CampusRoutine = { id: routine?.id ?? newId(), name: name.trim() || 'Routine', items: items.filter((i) => i.seq.length) }
    persist(routine ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r])
  }

  return (
    <div className="page form">
      <h2>{routine ? 'Campus-Routine bearbeiten' : 'Neue Campus-Routine'}</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {items.map((it, i) => (
        <div key={i} className="card editor-block">
          <div className="row">
            <b>Übung {i + 1}</b>
            <button className="icon" onClick={() => (setItems(items.filter((_, j) => j !== i)), setTexts(texts.filter((_, j) => j !== i)))} aria-label="Entfernen">
              ✕
            </button>
          </div>
          <label>
            Sprossen (z.B. 1-4-7)
            <input
              inputMode="numeric"
              value={texts[i] ?? ''}
              onChange={(e) => {
                setTexts(texts.map((t, j) => (j === i ? e.target.value : t)))
                upd(i, { seq: parseSeq(e.target.value) })
              }}
            />
          </label>
          <div className="grid3">
            <label>
              Art
              <select value={it.style} onChange={(e) => upd(i, { style: e.target.value as CampusStyle })}>
                {STYLES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sprossen
              <select value={it.rung ?? ''} onChange={(e) => upd(i, { rung: e.target.value || undefined })}>
                <option value="">–</option>
                {RUNG_TYPES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Greift zuerst weiter
              <select value={it.lead} onChange={(e) => upd(i, { lead: e.target.value as CampusItem['lead'] })}>
                <option value="alt">Abwechselnd</option>
                <option value="R">Rechts</option>
                <option value="L">Links</option>
              </select>
            </label>
            <label>
              Sätze
              <input type="number" inputMode="numeric" value={it.sets} onChange={(e) => upd(i, { sets: Number(e.target.value) || 1 })} />
            </label>
            <label>
              Wdh.
              <input type="number" inputMode="numeric" value={it.reps} onChange={(e) => upd(i, { reps: Number(e.target.value) || 1 })} />
            </label>
            <label>
              Pause s
              <input type="number" inputMode="numeric" value={it.restSec} onChange={(e) => upd(i, { restSec: Number(e.target.value) || 0 })} />
            </label>
            <label>
              Notiz
              <input value={it.note ?? ''} onChange={(e) => upd(i, { note: e.target.value || undefined })} />
            </label>
          </div>
        </div>
      ))}
      <button
        className="btn small"
        onClick={() => {
          const last = items.at(-1)
          setItems([...items, last ? { ...last } : { seq: [1, 3, 5], style: 'ladder', lead: 'alt', sets: 3, reps: 1, restSec: 180 }])
          setTexts([...texts, last ? seqText(last.seq) : '1-3-5'])
        }}
      >
        + Übung
      </button>
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="btn primary" disabled={busy || !items.some((i) => i.seq.length)} onClick={saveIt}>
          Speichern
        </button>
        {routine && (
          <button className="btn danger" disabled={busy} onClick={() => persist(list.filter((x) => x.id !== routine.id))}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}
